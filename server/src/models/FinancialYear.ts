import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IFinancialYear extends Document {
  companyId: Types.ObjectId;
  bookId: Types.ObjectId;
  name: string;
  code: string;
  startDate: Date;
  endDate: Date;
  status: 'OPEN' | 'CLOSED';
  closedBy?: Types.ObjectId;
  closedAt?: Date;
  closingJournalId?: Types.ObjectId;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const FinancialYearSchema = new Schema<IFinancialYear>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    bookId: { type: Schema.Types.ObjectId, ref: 'AccountingBook', required: true, index: true },
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    status: { type: String, enum: ['OPEN', 'CLOSED'], default: 'OPEN' },
    closedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    closedAt: { type: Date },
    closingJournalId: { type: Schema.Types.ObjectId, ref: 'JournalEntry' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

FinancialYearSchema.index({ bookId: 1, code: 1 }, { unique: true });

export const FinancialYear = mongoose.model<IFinancialYear>('FinancialYear', FinancialYearSchema);

