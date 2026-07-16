import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InjectRedis } from '@nestjs-modules/ioredis';
import Redis from 'ioredis';
import { Device } from './entities/device.entity';
import { KeyGenerator } from 'find-my';
import { CreateDeviceDto } from './dto/create-device.dto';
import { UpdateDeviceDto } from './dto/update-device.dto';

@Injectable()
export class DevicesService {
  constructor(
    @InjectRepository(Device)
    private readonly repository: Repository<Device>,
    @InjectRedis() private readonly valkey: Redis,
  ) {}

  async create(dto: CreateDeviceDto): Promise<Device> {
    let code = dto.code;

    if (!code) {
      const counter = await this.valkey.incr('device_code_seq');
      code = `DEV${counter.toString().padStart(5, '0')}`;
    }

    const privateKeys = dto.privateKeys?.length
      ? dto.privateKeys
      : KeyGenerator.generatePrivateKeys(50);

    const device = this.repository.create({
      ...dto,
      code,
      privateKeys,
    });

    return await this.repository.save(device);
  }

  async findOne(id: string): Promise<Device> {
    const device = await this.repository.findOne({ where: { id } });
    if (!device) {
      throw new HttpException('Device not found', HttpStatus.NOT_FOUND);
    }
    return device;
  }

  async update(id: string, updateData: UpdateDeviceDto): Promise<Device> {
    await this.repository.update(id, updateData);
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    await this.repository.delete(id);
  }

  async list(
    cursor?: string,
    limit: number = 20,
    q?: string,
    icon?: string,
    battery?: string,
  ): Promise<{ data: Device[]; nextCursor: string | null }> {
    const query = this.repository
      .createQueryBuilder('device')
      .orderBy('device.id', 'DESC')
      .limit(limit);

    if (q) {
      query.andWhere('(device.name ILIKE :q OR device.code ILIKE :q)', {
        q: `%${q}%`,
      });
    }

    if (icon && icon !== 'all') {
      query.andWhere('device.icon = :icon', { icon });
    }

    if (battery && battery !== 'all') {
      query.andWhere('device.batteryStatus = :battery', {
        battery: Number(battery),
      });
    }

    if (cursor) {
      query.andWhere('device.id < :cursor', { cursor });
    }

    const data = await query.getMany();
    const nextCursor = data.length > 0 ? data[data.length - 1].id : null;

    return { data, nextCursor };
  }

  async getKeyfile(id: string): Promise<{ buffer: Buffer; filename: string }> {
    const device = await this.findOne(id);

    if (!device.privateKeys || device.privateKeys.length === 0) {
      throw new HttpException(
        'Device has no private keys',
        HttpStatus.BAD_REQUEST,
      );
    }

    const buffer = KeyGenerator.buildKeyfileBuffer(device.privateKeys);

    return {
      buffer,
      filename: `${device.code}.keyfile`,
    };
  }
}
