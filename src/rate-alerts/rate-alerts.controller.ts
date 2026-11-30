import { Body, Controller, Get, Put, Req } from '@nestjs/common';
import { UserResponse } from '../users/user-response.type';
import {
  RateAlertSettingsInput,
  RateAlertsService,
} from './rate-alerts.service';

// Every signed-in User manages their own Rate Alerts, whatever their Role.
@Controller('rate-alerts')
export class RateAlertsController {
  constructor(private readonly rateAlertsService: RateAlertsService) {}

  @Get('me')
  getMine(@Req() request: { user: UserResponse }) {
    return this.rateAlertsService.getSettings(request.user.id);
  }

  @Put('me')
  updateMine(
    @Body() body: RateAlertSettingsInput,
    @Req() request: { user: UserResponse },
  ) {
    return this.rateAlertsService.updateSettings(request.user.id, body ?? {});
  }
}
