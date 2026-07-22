import { v7 as uuidv7 } from 'uuid';
import {
  Entity,
  PrimaryColumn,
  Column,
  BeforeInsert,
  OneToMany,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { LocationHistory } from '../../location/entities/location-history.entity';
import { User } from '../../users/entities/user.entity';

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

  @Column({ name: 'user_id' })
  userId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column()
  name: string;

  @Column({ unique: true })
  code: string;

  @Column({ nullable: true })
  color: string;

  @Column({ nullable: true })
  icon: string;

  @Column({ name: 'private_keys', type: 'text', array: true, nullable: true })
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

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => LocationHistory, (history) => history.device)
  locationHistories: LocationHistory[];

  @BeforeInsert()
  generateId() {
    if (!this.id) this.id = uuidv7();
  }
}
