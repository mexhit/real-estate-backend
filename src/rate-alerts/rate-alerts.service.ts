import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  EXCHANGE_RATE_CURRENCIES,
  ExchangeRateCurrency,
} from '../exchange-rates/exchange-rate.entity';
import { ExchangeRatesService } from '../exchange-rates/exchange-rates.service';
import { MailService } from '../mail/mail.service';
import { User } from '../users/user.entity';
import { RateAlert } from './rate-alert.entity';

export type RateAlertSetting = {
  currency: ExchangeRateCurrency;
  enabled: boolean;
  margin: number | null;
};

export type RateAlertSettings = {
  email: string | null;
  alerts: RateAlertSetting[];
};

export type RateAlertSettingsInput = {
  email?: string | null;
  alerts?: Array<{
    currency: ExchangeRateCurrency;
    enabled?: boolean;
    margin?: number | null;
  }>;
};

const MAX_MARGIN = 99.99;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const roundTo = (value: number, decimals: number) => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

const isValidMargin = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isFinite(value) &&
  value > 0 &&
  value <= MAX_MARGIN &&
  roundTo(value, 2) === value;

@Injectable()
export class RateAlertsService implements OnModuleInit {
  private readonly logger = new Logger(RateAlertsService.name);

  constructor(
    @InjectRepository(RateAlert)
    private readonly alertRepository: Repository<RateAlert>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly exchangeRatesService: ExchangeRatesService,
    private readonly mailService: MailService,
    private readonly configService: ConfigService,
  ) {}

  onModuleInit(): void {
    this.exchangeRatesService.onRecorded(() => void this.evaluate());
  }

  async getSettings(userId: number): Promise<RateAlertSettings> {
    const [user, rows] = await Promise.all([
      this.userRepository.findOneByOrFail({ id: userId }),
      this.alertRepository.find({ where: { userId } }),
    ]);
    return {
      email: user.rateAlertEmail,
      alerts: EXCHANGE_RATE_CURRENCIES.map((currency) => {
        const row = rows.find((r) => r.currency === currency);
        return {
          currency,
          enabled: row?.enabled ?? false,
          margin: row?.margin ?? null,
        };
      }),
    };
  }

  async updateSettings(
    userId: number,
    input: RateAlertSettingsInput,
  ): Promise<RateAlertSettings> {
    const user = await this.userRepository.findOneByOrFail({ id: userId });
    const existing = await this.alertRepository.find({ where: { userId } });

    let email = user.rateAlertEmail;
    if (input.email !== undefined) {
      const trimmed = (input.email ?? '').trim();
      if (trimmed && !EMAIL_PATTERN.test(trimmed)) {
        throw new BadRequestException('email is not a valid address');
      }
      email = trimmed || null;
    }

    const changes = new Map<ExchangeRateCurrency, RateAlert>();
    for (const item of input.alerts ?? []) {
      if (!EXCHANGE_RATE_CURRENCIES.includes(item?.currency)) {
        throw new BadRequestException(
          `currency must be one of ${EXCHANGE_RATE_CURRENCIES.join(', ')}`,
        );
      }
      const row =
        existing.find((r) => r.currency === item.currency) ??
        this.alertRepository.create({
          userId,
          currency: item.currency,
          enabled: false,
          margin: null,
          baselineRate: null,
          baselineSource: null,
        });
      const wasEnabled = row.enabled;
      const previousMargin = row.margin;

      if (item.margin !== undefined) {
        if (item.margin !== null && !isValidMargin(item.margin)) {
          throw new BadRequestException(
            `margin must be greater than 0, at most ${MAX_MARGIN}, with up to 2 decimals`,
          );
        }
        row.margin = item.margin;
      }
      if (item.enabled !== undefined) row.enabled = item.enabled === true;

      if (row.enabled) {
        if (!email) {
          throw new BadRequestException(
            'an alert address is needed to turn alerts on',
          );
        }
        if (row.margin === null) {
          throw new BadRequestException(
            `a margin is needed to turn ${item.currency} alerts on`,
          );
        }
      }
      // A new or stale baseline must not fire straight away.
      if (row.enabled && (!wasEnabled || row.margin !== previousMargin)) {
        await this.resetBaseline(row);
      }
      changes.set(item.currency, row);
    }

    // Clearing the address turns every alert off.
    if (!email) {
      for (const row of existing) {
        if (row.enabled) {
          row.enabled = false;
          changes.set(row.currency, row);
        }
      }
    }

    user.rateAlertEmail = email;
    await this.userRepository.save(user);
    if (changes.size > 0) {
      await this.alertRepository.save([...changes.values()]);
    }
    return this.getSettings(userId);
  }

  /**
   * Checks every enabled Rate Alert against the latest Sell Rate and emails
   * the ones whose move reached the Margin. Never throws: a mail problem must
   * not reach whoever recorded the rates.
   */
  async evaluate(): Promise<void> {
    try {
      for (const currency of EXCHANGE_RATE_CURRENCIES) {
        await this.evaluateCurrency(currency);
      }
    } catch (error) {
      this.logger.error(
        `Rate alert evaluation failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async resetBaseline(row: RateAlert): Promise<void> {
    const latest = await this.exchangeRatesService.findLatest(row.currency);
    row.baselineRate = latest?.buy ?? null;
    row.baselineSource = latest?.source ?? null;
  }

  private async evaluateCurrency(
    currency: ExchangeRateCurrency,
  ): Promise<void> {
    const latest = await this.exchangeRatesService.findLatest(currency);
    if (!latest) return;

    const rows = await this.alertRepository.find({
      where: { currency, enabled: true },
    });
    for (const row of rows) {
      try {
        await this.evaluateRow(
          row,
          latest.buy,
          latest.source,
          latest.fetchedAt,
        );
      } catch (error) {
        this.logger.error(
          `Rate alert ${row.id} failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }

  private async evaluateRow(
    row: RateAlert,
    rate: number,
    source: string,
    fetchedAt: Date,
  ): Promise<void> {
    const user = await this.userRepository.findOneBy({ id: row.userId });
    if (
      !user ||
      !user.isActive ||
      !user.passwordHash ||
      !user.rateAlertEmail ||
      row.margin === null
    ) {
      return;
    }

    // First sight of a rate, or a different Rate Source: just rebase.
    if (row.baselineRate === null || row.baselineSource !== source) {
      await this.alertRepository.update(
        { id: row.id },
        { baselineRate: rate, baselineSource: source },
      );
      return;
    }

    const move = roundTo(rate - row.baselineRate, 4);
    if (Math.abs(move) < row.margin) return;

    // Claim the move first so overlapping evaluations cannot send it twice.
    const claimed = await this.alertRepository
      .createQueryBuilder()
      .update(RateAlert)
      .set({ baselineRate: rate })
      .where('id = :id AND "baselineRate" = :previous', {
        id: row.id,
        previous: row.baselineRate,
      })
      .execute();
    if (!claimed.affected) return;

    try {
      await this.mailService.sendRateAlert({
        to: user.rateAlertEmail,
        firstName: user.firstName,
        currency: row.currency,
        previousRate: row.baselineRate,
        newRate: rate,
        source,
        fetchedAt,
        dashboardUrl: this.configService
          .get<string>('FRONTEND_URL', 'http://localhost:3010')
          .replace(/\/+$/, ''),
      });
    } catch (error) {
      // The baseline only advances when the email went out.
      await this.alertRepository.update(
        { id: row.id, baselineRate: rate },
        { baselineRate: row.baselineRate },
      );
      this.logger.error(
        `Rate alert email for user ${row.userId} failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
