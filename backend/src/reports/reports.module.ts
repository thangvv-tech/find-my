import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';
import { ReportsProcessor } from './reports.processor';
import { LocationModule } from '../location/location.module';
import { DevicesModule } from '../devices/devices.module';
import { AppleAccount } from '../accounts/entities/apple-account.entity';
import { Device } from '../devices/entities/device.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([AppleAccount, Device]),
    BullModule.registerQueue({
      name: 'reports-sync',
    }),
    LocationModule,
    DevicesModule,
  ],
  controllers: [ReportsController],
  providers: [ReportsService, ReportsProcessor],
})
export class ReportsModule {}
