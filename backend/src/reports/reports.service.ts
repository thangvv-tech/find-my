import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppleAccount } from '../accounts/entities/apple-account.entity';
import { Device } from '../devices/entities/device.entity';

@Injectable()
export class ReportsService {
  constructor(
    @InjectQueue('reports-sync') private reportsQueue: Queue,
    @InjectRepository(AppleAccount)
    private accountRepository: Repository<AppleAccount>,
    @InjectRepository(Device)
    private deviceRepository: Repository<Device>,
  ) {}

  async triggerSync(deviceId?: string) {
    if (deviceId) {
      await this.reportsQueue.add(
        'sync-chunk',
        { deviceIds: [deviceId] },
        {
          jobId: `sync-device-${deviceId}-${Date.now()}`,
          removeOnComplete: true,
          removeOnFail: 10,
        },
      );
      return { message: 'Sync job queued for specific device' };
    }

    // Lấy toàn bộ thiết bị và chia thành các chunk 50 devices
    const devices = await this.deviceRepository.find({ select: { id: true } });
    if (devices.length === 0) {
      return { message: 'No devices to sync' };
    }

    const chunkSize = 50;
    let queuedChunks = 0;

    for (let i = 0; i < devices.length; i += chunkSize) {
      const chunk = devices.slice(i, i + chunkSize).map((d) => d.id);
      await this.reportsQueue.add(
        'sync-chunk',
        { deviceIds: chunk },
        {
          jobId: `sync-chunk-${Date.now()}-${i}`,
          removeOnComplete: true,
          removeOnFail: 10,
        },
      );
      queuedChunks++;
    }

    return {
      message: `Sync job queued in ${queuedChunks} chunks for ${devices.length} devices`,
    };
  }
}
