import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IBankStatement extends Document {
  companyId: Types.ObjectId;
  bookId: Types.ObjectId;
  accountId: Types.ObjectId;
  statementName: string;
  startDate: Date;
  endDate: Date;
  openingBalanceMinor: number;
  closingBalanceMinor: number;
  bookBalanceAtEndMinor: number;
  status: 'IMPORTED' | 'IN_PROGRESS' | 'RECONCILED' | 'REVERSED';
  reconciledBy?: Types.ObjectId;
  reconciledAt?: Date;
  reversedBy?: Types.ObjectId;
  reversedAt?: Date;
  reversalReason?: string;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const BankStatementSchema = new Schema<IBankStatement>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    bookId: { type: Schema.Types.ObjectId, ref: 'AccountingBook', required: true, index: true },
    accountId: { type: Schema.Types.ObjectId, ref: 'Account', required: true, index: true },
    statementName: { type: String, required: true, trim: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    openingBalanceMinor: { type: Number, required: true, default: 0 },
    closingBalanceMinor: { type: Number, required: true, default: 0 },
    bookBalanceAtEndMinor: { type: Number, required: true, default: 0 },
    status: {
      type: String,
      enum: ['IMPORTED', 'IN_PROGRESS', 'RECONCILED', 'REVERSED'],
      default: 'IMPORTED',
    },
    reconciledBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reconciledAt: { type: Date },
    reversedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reversedAt: { type: Date },
    reversalReason: { type: String, trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export const BankStatement = mongoose.model<IBankStatement>('BankStatement', BankStatementSchema);

export interface IMatchedJournalRef {
  journalId: Types.ObjectId;
  lineId: Types.ObjectId;
  matchedAmountMinor: number;
}

export interface IBankStatementLine extends Document {
  companyId: Types.ObjectId;
  bookId: Types.ObjectId;
  statementId: Types.ObjectId;
  accountId: Types.ObjectId;
  txDate: Date;
  reference: string;
  description: string;
  amountMinor: number; // positive = deposit, negative = withdrawal
  dedupeHash: string;
  matchStatus: 'UNMATCHED' | 'MATCHED' | 'PARTIAL' | 'ADJUSTED';
  matchedRefs: IMatchedJournalRef[];
  matchedTotalMinor: number;
  adjustmentJournalId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const MatchedRefSchema = new Schema<IMatchedJournalRef>(
  {
    journalId: { type: Schema.Types.ObjectId, ref: 'JournalEntry', required: true },
    lineId: { type: Schema.Types.ObjectId, required: true },
    matchedAmountMinor: { type: Number, required: true },
  },
  { _id: false }
);

const BankStatementLineSchema = new Schema<IBankStatementLine>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    bookId: { type: Schema.Types.ObjectId, ref: 'AccountingBook', required: true, index: true },
    statementId: { type: Schema.Types.ObjectId, ref: 'BankStatement', required: true, index: true },
    accountId: { type: Schema.Types.ObjectId, ref: 'Account', required: true, index: true },
    txDate: { type: Date, required: true },
    reference: { type: String, default: '', trim: true },
    description: { type: String, default: '', trim: true },
    amountMinor: { type: Number, required: true },
    dedupeHash: { type: String, required: true },
    matchStatus: {
      type: String,
      enum: ['UNMATCHED', 'MATCHED', 'PARTIAL', 'ADJUSTED'],
      default: 'UNMATCHED',
    },
    matchedRefs: { type: [MatchedRefSchema], default: [] },
    matchedTotalMinor: { type: Number, default: 0 },
    adjustmentJournalId: { type: Schema.Types.ObjectId, ref: 'JournalEntry' },
  },
  { timestamps: true }
);

BankStatementLineSchema.index({ accountId: 1, dedupeHash: 1 }, { unique: true });

export const BankStatementLine = mongoose.model<IBankStatementLine>(
  'BankStatementLine',
  BankStatementLineSchema
);

