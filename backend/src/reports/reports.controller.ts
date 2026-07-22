import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { ReportsService } from './reports.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtPayload } from '../auth/jwt.strategy';
import { DevicesService } from '../devices/devices.service';

@Controller('reports')
@UseGuards(JwtAuthGuard)
export class ReportsController {
  constructor(
    private readonly reportsService: ReportsService,
    private readonly devicesService: DevicesService,
  ) {}

  @Post('re-sync')
  async reSync(
    @Body('deviceId') deviceId: string | undefined,
    @CurrentUser() user: JwtPayload,
  ) {
    if (deviceId) {
      await this.devicesService.findOne(deviceId, user.sub); // throws 404 if not owned
    }
    return this.reportsService.triggerSync(deviceId);
  }
}
