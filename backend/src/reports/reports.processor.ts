/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access */
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { InjectRedis } from '@nestjs-modules/ioredis';
import Redis from 'ioredis';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { LocationSmootherService } from '../location/location.service';
import { AppleAccount as AppleAccountEntity } from '../accounts/entities/apple-account.entity';
import { Device, BatteryStatus } from '../devices/entities/device.entity';
import {
  AppleAccount,
  ReportsFetcher,
  KeyPair,
  RemoteAnisetteProvider,
} from 'find-my';

@Processor('reports-sync')
export class ReportsProcessor extends WorkerHost {
  private readonly logger = new Logger(ReportsProcessor.name);

  constructor(
    @InjectRedis() private readonly valkey: Redis,
    private readonly smootherService: LocationSmootherService,
    @InjectRepository(AppleAccountEntity)
    private readonly accountRepo: Repository<AppleAccountEntity>,
    @InjectRepository(Device)
    private readonly deviceRepo: Repository<Device>,
    private readonly configService: ConfigService,
  ) {
    super();
  }

  async process(job: Job<any, any, string>): Promise<any> {
    const { deviceIds } = job.data;
    if (!deviceIds || !deviceIds.length) return;

    // 1. Tìm account đang rảnh rỗi (idle) nhất
    const accountEntity = await this.accountRepo
      .createQueryBuilder('acc')
      .where('acc.isActive = :active AND acc.isSyncing = :syncing', {
        active: true,
        syncing: false,
      })
      .orderBy('acc.lastSyncedAt', 'ASC', 'NULLS FIRST')
      .getOne();

    if (!accountEntity) {
      this.logger.warn('No idle Apple Account available. Retrying later.');
      throw new Error('No idle Apple Account available'); // BullMQ sẽ tự retry
    }

    // 2. Lock account bằng update DB để tránh race condition
    const updateResult = await this.accountRepo.update(
      { id: accountEntity.id, isSyncing: false },
      { isSyncing: true },
    );

    if (updateResult.affected === 0) {
      this.logger.warn(
        `Account ${accountEntity.id} grabbed by another worker.`,
      );
      throw new Error('Account grabbed by another worker');
    }

    try {
      this.logger.log(
        `Using account ${accountEntity.id} to sync ${deviceIds.length} devices.`,
      );

      if (!accountEntity.session) {
        throw new Error('Account missing session state');
      }

      // 3. Load devices
      const devices = await this.deviceRepo.find({
        where: { id: In(deviceIds as string[]) },
      });

      // Initialize find-my AppleAccount from saved session state
      const anisetteUrl = this.configService.get<string>(
        'ANISETTE_URL',
        'http://localhost:6969',
      );
      const provider = new RemoteAnisetteProvider(anisetteUrl);
      const appleAccount = new AppleAccount(provider);
      appleAccount.state = accountEntity.session as any;

      const fetcher = new ReportsFetcher(appleAccount);

      const endDate = new Date();
      const startDate = new Date(endDate.getTime() - 24 * 60 * 60 * 1000); // Fetch last 24h

      for (const device of devices) {
        if (!device.privateKeys || device.privateKeys.length === 0) continue;

        const deviceKeys = device.privateKeys.map(
          (k) => new KeyPair(Buffer.from(k, 'base64')),
        );
        const reports = await fetcher.fetchReports(
          deviceKeys,
          startDate.getTime(),
          endDate.getTime(),
        );

        if (reports.length > 0) {
          const deviceReports = reports.map((r) => ({
            timestamp: new Date(r.timestamp).toISOString(),
            lat: r.latitude,
            lon: r.longitude,
            acc: r.accuracy,
            batteryStatus:
              [
                BatteryStatus.FULL,
                BatteryStatus.MEDIUM,
                BatteryStatus.LOW,
                BatteryStatus.CRITICAL,
              ][(r as any).batteryLevel ?? 0] ?? BatteryStatus.FULL,
          }));
          await this.smootherService.processMicroBatch(
            device.id,
            deviceReports,
          );
        }
      }

      this.logger.log(
        `Successfully synced reports for account: ${accountEntity.id}`,
      );
      return { status: 'success' };
    } catch (error: any) {
      this.logger.error(`Error syncing reports: ${error.message}`);
      throw error;
    } finally {
      // Release Account Lock
      await this.accountRepo.update(
        { id: accountEntity.id },
        { isSyncing: false, lastSyncedAt: new Date() },
      );
    }
  }
}
