import { Controller, Get, Param, Query } from '@nestjs/common';
import { LocationSmootherService } from './location.service';

@Controller('devices')
export class LocationController {
  constructor(private readonly smootherService: LocationSmootherService) {}

  @Get(':deviceId/locations')
  async list(
    @Param('deviceId') deviceId: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: number,
  ) {
    const take = limit ? Number(limit) : 50;
    return this.smootherService.list(deviceId, cursor, take);
  }
}
