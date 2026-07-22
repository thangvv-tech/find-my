import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AppleAccount } from '../../accounts/entities/apple-account.entity';
import { Device } from '../../devices/entities/device.entity';
import { LocationHistory } from '../../location/entities/location-history.entity';
import { User } from '../../users/entities/user.entity';
import { Account } from '../../users/entities/account.entity';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get<string>('POSTGRES_HOST'),
        port: configService.get<number>('POSTGRES_PORT'),
        username: configService.get<string>('POSTGRES_USER'),
        password: configService.get<string>('POSTGRES_PASSWORD'),
        database: configService.get<string>('POSTGRES_DB'),
        entities: [AppleAccount, Device, LocationHistory, User, Account],
        synchronize: true, // Only for development
      }),
    }),
  ],
})
export class DatabaseModule {}
