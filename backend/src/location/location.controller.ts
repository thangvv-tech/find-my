import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { LocationSmootherService } from './location.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtPayload } from '../auth/jwt.strategy';
import { DevicesService } from '../devices/devices.service';

@Controller('devices')
@UseGuards(JwtAuthGuard)
export class LocationController {
  constructor(
    private readonly smootherService: LocationSmootherService,
    private readonly devicesService: DevicesService,
  ) {}

  @Get(':deviceId/locations')
  async list(
    @Param('deviceId') deviceId: string,
    @CurrentUser() user: JwtPayload,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: number,
  ) {
    await this.devicesService.findOne(deviceId, user.sub); // throws 404 if not owned
    const take = limit ? Number(limit) : 50;
    return this.smootherService.list(deviceId, cursor, take);
  }
}
