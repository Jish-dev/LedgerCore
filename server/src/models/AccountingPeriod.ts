import mongoose, { Document, Schema, Types } from 'mongoose';
import { PERIOD_STATUSES, PeriodStatus } from '../types/accounting';

export interface IPeriodHistoryEntry {
  action: 'CREATED' | 'OPENED' | 'CLOSED' | 'LOCKED' | 'REOPENED';
  actorId: Types.ObjectId;
  actorName: string;
  reason?: string;
  timestamp: Date;
}

export interface IAccountingPeriod extends Document {
  companyId: Types.ObjectId;
  bookId: Types.ObjectId;
  financialYearId: Types.ObjectId;
  periodNumber: number;
  name: string;
  startDate: Date;
  endDate: Date;
  status: PeriodStatus;
  closedBy?: Types.ObjectId;
  closedAt?: Date;
  lockedBy?: Types.ObjectId;
  lockedAt?: Date;
  reopenedBy?: Types.ObjectId;
  reopenedAt?: Date;
  reopenReason?: string;
  history: IPeriodHistoryEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const PeriodHistorySchema = new Schema<IPeriodHistoryEntry>(
  {
    action: { type: String, enum: ['CREATED', 'OPENED', 'CLOSED', 'LOCKED', 'REOPENED'], required: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    actorName: { type: String, required: true },
    reason: { type: String, trim: true },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const AccountingPeriodSchema = new Schema<IAccountingPeriod>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    bookId: { type: Schema.Types.ObjectId, ref: 'AccountingBook', required: true, index: true },
    financialYearId: { type: Schema.Types.ObjectId, ref: 'FinancialYear', required: true, index: true },
    periodNumber: { type: Number, required: true, min: 1, max: 13 },
    name: { type: String, required: true, trim: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    status: { type: String, enum: PERIOD_STATUSES, default: 'UPCOMING' },
    closedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    closedAt: { type: Date },
    lockedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    lockedAt: { type: Date },
    reopenedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reopenedAt: { type: Date },
    reopenReason: { type: String, trim: true },
    history: { type: [PeriodHistorySchema], default: [] },
  },
  { timestamps: true }
);

AccountingPeriodSchema.index({ bookId: 1, financialYearId: 1, periodNumber: 1 }, { unique: true });
AccountingPeriodSchema.index({ bookId: 1, startDate: 1, endDate: 1 });

export const AccountingPeriod = mongoose.model<IAccountingPeriod>('AccountingPeriod', AccountingPeriodSchema);

