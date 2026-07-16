import { v7 as uuidv7 } from 'uuid';
import {
  Entity,
  PrimaryColumn,
  Column,
  BeforeInsert,
  OneToMany,
} from 'typeorm';
import { LocationHistory } from '../../location/entities/location-history.entity';

export enum BatteryStatus {
  FULL = 'full',
  MEDIUM = 'medium',
  LOW = 'low',
  CRITICAL = 'critical',
}

@Entity('devices')
export class Device {
  @PrimaryColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ unique: true })
  code: string;

  @Column({ nullable: true })
  color: string;

  @Column({ nullable: true })
  icon: string;

  @Column('text', { array: true, nullable: true })
  privateKeys: string[];

  // Latest status tracking
  @Column({ name: 'latest_lat', type: 'float', nullable: true })
  latestLat: number;

  @Column({ name: 'latest_lon', type: 'float', nullable: true })
  latestLon: number;

  @Column({ name: 'latest_acc', type: 'float', nullable: true })
  latestAcc: number;

  @Column({ name: 'latest_report_at', type: 'timestamptz', nullable: true })
  latestReportAt: Date;

  @Column({ name: 'battery_status', type: 'varchar', nullable: true })
  batteryStatus: BatteryStatus;

  @OneToMany(() => LocationHistory, (history) => history.device)
  locationHistories: LocationHistory[];

  @BeforeInsert()
  generateId() {
    if (!this.id) {
      this.id = uuidv7();
    }
  }
}
