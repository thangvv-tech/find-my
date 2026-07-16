import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InjectRedis } from '@nestjs-modules/ioredis';
import Redis from 'ioredis';
import { LocationHistory } from './entities/location-history.entity';
import { Device, BatteryStatus } from '../devices/entities/device.entity';

export interface ProcessedReport {
  timestamp: string | Date;
  lat: number;
  lon: number;
  acc: number;
  batteryStatus: BatteryStatus;
}

@Injectable()
export class LocationSmootherService {
  private readonly EARTH_RADIUS = 6371000; // meters
  private readonly MAX_DISTANCE = 100; // meters

  constructor(
    @InjectRepository(LocationHistory)
    private readonly repository: Repository<LocationHistory>,
    @InjectRepository(Device)
    private readonly deviceRepo: Repository<Device>,
    @InjectRedis() private readonly valkey: Redis,
  ) {}

  private haversine(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number,
  ): number {
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.asin(Math.sqrt(a));
    return this.EARTH_RADIUS * c;
  }

  async list(
    deviceId: string,
    cursor?: string,
    limit: number = 50,
  ): Promise<{ data: LocationHistory[]; nextCursor: string | null }> {
    const query = this.repository
      .createQueryBuilder('history')
      .where('history.device = :deviceId', { deviceId })
      .orderBy('history.endAt', 'DESC')
      .limit(limit);

    if (cursor) {
      query.andWhere('history.id < :cursor', { cursor });
    }

    const data = await query.getMany();
    const nextCursor = data.length > 0 ? data[data.length - 1].id : null;

    return { data, nextCursor };
  }

  async processMicroBatch(deviceId: string, reports: ProcessedReport[]) {
    if (!reports || reports.length === 0) return;
    reports.sort(
      (a, b) =>
        new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
    );

    for (const report of reports) {
      const ts = new Date(report.timestamp);
      const lat = report.lat;
      const lon = report.lon;
      const acc = report.acc;
      const battery = report.batteryStatus;

      const cacheKey = `cluster:${deviceId}`;
      let state = await this.valkey.hgetall(cacheKey);

      // Self-Healing
      if (!state || !state.historyId) {
        const lastRecord = await this.repository.findOne({
          where: { device: { id: deviceId } },
          order: { startAt: 'DESC' },
        });
        if (lastRecord) {
          const w = 1 / (lastRecord.acc * lastRecord.acc);
          state = {
            historyId: lastRecord.id,
            anchorLat: lastRecord.lat.toString(),
            anchorLon: lastRecord.lon.toString(),
            startAt: lastRecord.startAt.toISOString(),
            endAt: lastRecord.endAt.toISOString(),
            sumW: w.toString(),
            sumLatW: (lastRecord.lat * w).toString(),
            sumLonW: (lastRecord.lon * w).toString(),
          };
        }
      }

      // Idempotency
      if (
        state &&
        state.endAt &&
        ts.getTime() <= new Date(state.endAt).getTime()
      ) {
        continue;
      }

      let distance = Infinity;
      if (state && state.anchorLat && state.anchorLon) {
        distance = this.haversine(
          parseFloat(state.anchorLat),
          parseFloat(state.anchorLon),
          lat,
          lon,
        );
      }

      if (distance <= this.MAX_DISTANCE && state && state.historyId) {
        // [STATIONARY] Inverse-Variance Fusing
        const w = 1 / (acc * acc);
        const sumW = parseFloat(state.sumW) + w;
        const sumLatW = parseFloat(state.sumLatW) + lat * w;
        const sumLonW = parseFloat(state.sumLonW) + lon * w;

        const optLat = sumLatW / sumW;
        const optLon = sumLonW / sumW;
        let optAcc = Math.sqrt(1 / sumW);
        if (optAcc < 5) optAcc = 5;

        await this.repository.update(state.historyId, {
          lat: optLat,
          lon: optLon,
          acc: optAcc,
          batteryStatus: battery,
          endAt: ts,
        });

        await this.deviceRepo.update(deviceId, {
          latestLat: optLat,
          latestLon: optLon,
          latestAcc: optAcc,
          latestReportAt: ts,
          batteryStatus: battery,
        });

        await this.valkey.hset(cacheKey, {
          endAt: ts.toISOString(),
          sumW: sumW.toString(),
          sumLatW: sumLatW.toString(),
          sumLonW: sumLonW.toString(),
        });
      } else {
        // [MOVEMENT / NEW CLUSTER]
        const w = 1 / (acc * acc);
        const newRecord = this.repository.create({
          device: { id: deviceId },
          lat,
          lon,
          acc,
          batteryStatus: battery,
          startAt: ts,
          endAt: ts,
        });
        const saved = await this.repository.save(newRecord);

        await this.deviceRepo.update(deviceId, {
          latestLat: lat,
          latestLon: lon,
          latestAcc: acc,
          latestReportAt: ts,
          batteryStatus: battery,
        });

        await this.valkey.hset(cacheKey, {
          historyId: saved.id,
          anchorLat: lat.toString(),
          anchorLon: lon.toString(),
          startAt: ts.toISOString(),
          endAt: ts.toISOString(),
          sumW: w.toString(),
          sumLatW: (lat * w).toString(),
          sumLonW: (lon * w).toString(),
        });
      }
    }
  }
}
