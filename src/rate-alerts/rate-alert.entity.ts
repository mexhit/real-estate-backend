import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { numericColumnTransformer } from '../areas/numeric-column.transformer';
import { ExchangeRateCurrency } from '../exchange-rates/exchange-rate.entity';

@Entity()
@Index('UQ_rate_alert_user_currency', ['userId', 'currency'], { unique: true })
export class RateAlert {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  userId: number;

  @Column()
  currency: ExchangeRateCurrency;

  @Column({ default: false })
  enabled: boolean;

  // Lek; the smallest Sell Rate move that fires the alert.
  @Column({
    type: 'numeric',
    nullable: true,
    transformer: numericColumnTransformer,
  })
  margin: number | null;

  // The Alert Baseline and the Rate Source it was read from.
  @Column({
    type: 'numeric',
    nullable: true,
    transformer: numericColumnTransformer,
  })
  baselineRate: number | null;

  @Column({ type: 'varchar', nullable: true })
  baselineSource: string | null;

  @CreateDateColumn({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  updatedAt: Date;
}
