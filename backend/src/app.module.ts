import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './infra/database/database.module';
import { ValkeyModule } from './infra/valkey/valkey.module';
import { QueueModule } from './infra/queue/queue.module';
import { DevicesModule } from './devices/devices.module';
import { LocationModule } from './location/location.module';
import { ReportsModule } from './reports/reports.module';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }),
    ValkeyModule,
    QueueModule,
    DatabaseModule,
    UsersModule,
    AuthModule,
    DevicesModule,
    LocationModule,
    ReportsModule,
  ],
})
export class AppModule {}
