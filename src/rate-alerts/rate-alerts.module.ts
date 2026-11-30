import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ExchangeRatesModule } from '../exchange-rates/exchange-rates.module';
import { MailModule } from '../mail/mail.module';
import { User } from '../users/user.entity';
import { RateAlert } from './rate-alert.entity';
import { RateAlertsController } from './rate-alerts.controller';
import { RateAlertsService } from './rate-alerts.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([RateAlert, User]),
    ExchangeRatesModule,
    MailModule,
  ],
  controllers: [RateAlertsController],
  providers: [RateAlertsService],
  exports: [RateAlertsService],
})
export class RateAlertsModule {}
