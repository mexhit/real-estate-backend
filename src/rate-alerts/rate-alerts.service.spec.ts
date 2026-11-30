import { BadRequestException } from '@nestjs/common';
import { RateAlertsService } from './rate-alerts.service';

type Row = Record<string, any>;

function setup(opts: { user?: Row; rows?: Row[]; latest?: Row | null } = {}) {
  const user: Row = {
    id: 1,
    firstName: 'Ana',
    isActive: true,
    passwordHash: 'x',
    rateAlertEmail: 'alerts@x.com',
    ...opts.user,
  };
  const rows: Row[] = opts.rows ?? [];
  const latest =
    opts.latest === undefined
      ? { buy: 81.4, source: 'iliria', fetchedAt: new Date() }
      : opts.latest;
  const update = jest.fn().mockResolvedValue({ affected: 1 });
  const claim = { affected: 1 };
  const queryBuilder: any = {
    update: () => queryBuilder,
    set: () => queryBuilder,
    where: () => queryBuilder,
    execute: jest.fn().mockResolvedValue(claim),
  };
  const alertRepo: any = {
    find: jest.fn().mockResolvedValue(rows),
    create: (v: Row) => ({ ...v }),
    save: jest.fn().mockImplementation(async (v) => v),
    update,
    createQueryBuilder: () => queryBuilder,
  };
  const userRepo: any = {
    findOneByOrFail: jest.fn().mockResolvedValue(user),
    findOneBy: jest.fn().mockResolvedValue(user),
    save: jest.fn().mockImplementation(async (v) => v),
  };
  const rates: any = {
    findLatest: jest.fn().mockResolvedValue(latest),
    onRecorded: jest.fn(),
  };
  const mail: any = { sendRateAlert: jest.fn().mockResolvedValue(undefined) };
  const config: any = { get: (_k: string, d: string) => d };
  const service = new RateAlertsService(
    alertRepo,
    userRepo,
    rates,
    mail,
    config,
  );
  return { service, alertRepo, userRepo, mail, update, claim, user };
}

const row = (over: Row = {}): Row => ({
  id: 10,
  userId: 1,
  currency: 'USD',
  enabled: true,
  margin: 0.2,
  baselineRate: 81.6,
  baselineSource: 'iliria',
  ...over,
});

describe('RateAlertsService.updateSettings', () => {
  it('rejects enabling without an alert address', async () => {
    const { service } = setup({ user: { rateAlertEmail: null } });
    await expect(
      service.updateSettings(1, {
        alerts: [{ currency: 'USD', enabled: true, margin: 0.2 }],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects enabling without a margin and bad margins', async () => {
    const { service } = setup();
    await expect(
      service.updateSettings(1, {
        alerts: [{ currency: 'USD', enabled: true }],
      }),
    ).rejects.toThrow('margin is needed');
    for (const margin of [0, -1, 0.123, 100]) {
      await expect(
        service.updateSettings(1, {
          alerts: [{ currency: 'USD', enabled: true, margin }],
        }),
      ).rejects.toThrow('margin must be');
    }
  });

  it('sets the baseline from the latest rate when enabling', async () => {
    const { service, alertRepo } = setup();
    await service.updateSettings(1, {
      alerts: [{ currency: 'USD', enabled: true, margin: 0.2 }],
    });
    expect(alertRepo.save.mock.calls[0][0][0]).toMatchObject({
      enabled: true,
      margin: 0.2,
      baselineRate: 81.4,
      baselineSource: 'iliria',
    });
  });

  it('resets the baseline when the margin changes but not otherwise', async () => {
    const changed = setup({ rows: [row()] });
    await changed.service.updateSettings(1, {
      alerts: [{ currency: 'USD', margin: 0.3 }],
    });
    expect(changed.alertRepo.save.mock.calls[0][0][0].baselineRate).toBe(81.4);

    const same = setup({ rows: [row()] });
    await same.service.updateSettings(1, {
      alerts: [{ currency: 'USD', margin: 0.2 }],
    });
    expect(same.alertRepo.save.mock.calls[0][0][0].baselineRate).toBe(81.6);
  });

  it('turns every alert off when the address is cleared', async () => {
    const { service, alertRepo, userRepo } = setup({ rows: [row()] });
    await service.updateSettings(1, { email: '  ' });
    expect(userRepo.save.mock.calls[0][0].rateAlertEmail).toBeNull();
    expect(alertRepo.save.mock.calls[0][0][0].enabled).toBe(false);
  });

  it('rejects an invalid address', async () => {
    const { service } = setup();
    await expect(service.updateSettings(1, { email: 'nope' })).rejects.toThrow(
      'not a valid address',
    );
  });
});

describe('RateAlertsService.evaluate', () => {
  it.each([
    [81.4, 'fall'],
    [81.8, 'rise'],
  ])('emails when the rate moves to %s (%s) by the margin', async (rate) => {
    const { service, mail } = setup({
      rows: [row()],
      latest: { buy: rate, source: 'iliria', fetchedAt: new Date() },
    });
    await service.evaluate();
    expect(mail.sendRateAlert).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'alerts@x.com',
        previousRate: 81.6,
        newRate: rate,
      }),
    );
  });

  it('stays quiet below the margin', async () => {
    const { service, mail } = setup({
      rows: [row()],
      latest: { buy: 81.5, source: 'iliria', fetchedAt: new Date() },
    });
    await service.evaluate();
    expect(mail.sendRateAlert).not.toHaveBeenCalled();
  });

  it('rebases silently on a different Rate Source', async () => {
    const { service, mail, update } = setup({
      rows: [row()],
      latest: { buy: 70, source: 'other', fetchedAt: new Date() },
    });
    await service.evaluate();
    expect(mail.sendRateAlert).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledWith(
      { id: 10 },
      { baselineRate: 70, baselineSource: 'other' },
    );
  });

  it.each([
    ['deactivated', { isActive: false }],
    ['pending', { passwordHash: null }],
    ['without an address', { rateAlertEmail: null }],
  ])('sends nothing to a %s user', async (_name, user) => {
    const { service, mail } = setup({
      user,
      rows: [row()],
      latest: { buy: 82, source: 'iliria', fetchedAt: new Date() },
    });
    await service.evaluate();
    expect(mail.sendRateAlert).not.toHaveBeenCalled();
  });

  it('puts the baseline back when the send fails and never throws', async () => {
    const { service, mail, update } = setup({
      rows: [row()],
      latest: { buy: 81.4, source: 'iliria', fetchedAt: new Date() },
    });
    mail.sendRateAlert.mockRejectedValue(new Error('boom'));
    await expect(service.evaluate()).resolves.toBeUndefined();
    expect(update).toHaveBeenCalledWith(
      { id: 10, baselineRate: 81.4 },
      { baselineRate: 81.6 },
    );
  });

  it('does not send when another evaluation already claimed the move', async () => {
    const { service, mail, claim } = setup({
      rows: [row()],
      latest: { buy: 81.4, source: 'iliria', fetchedAt: new Date() },
    });
    claim.affected = 0;
    await service.evaluate();
    expect(mail.sendRateAlert).not.toHaveBeenCalled();
  });
});
