import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LocationHistory } from './entities/location-history.entity';
import { LocationSmootherService } from './location.service';
import { LocationController } from './location.controller';
import { Device } from '../devices/entities/device.entity';
import { DevicesModule } from '../devices/devices.module';

@Module({
  imports: [TypeOrmModule.forFeature([LocationHistory, Device]), DevicesModule],
  controllers: [LocationController],
  providers: [LocationSmootherService],
  exports: [LocationSmootherService],
})
export class LocationModule {}
