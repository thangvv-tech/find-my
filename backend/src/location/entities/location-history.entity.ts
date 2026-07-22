import { v7 as uuidv7 } from 'uuid';
import {
  Entity,
  PrimaryColumn,
  Column,
  BeforeInsert,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Device, BatteryStatus } from '../../devices/entities/device.entity';

@Entity('location_history')
export class LocationHistory {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'float' })
  lat: number;

  @Column({ type: 'float' })
  lon: number;

  @Column({ type: 'float' })
  acc: number;

  @Column({ name: 'battery_status', type: 'varchar', nullable: true })
  batteryStatus: BatteryStatus;

  @Column({ name: 'start_at', type: 'timestamptz' })
  startAt: Date;

  @Column({ name: 'end_at', type: 'timestamptz' })
  endAt: Date;

  @ManyToOne(() => Device, (device) => device.locationHistories, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'device_id' })
  device: Device;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @BeforeInsert()
  generateId() {
    if (!this.id) {
      this.id = uuidv7();
    }
  }
}
