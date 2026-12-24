import mongoose, { Document, Schema, Types } from 'mongoose';
import {
  JOURNAL_STATUSES,
  JournalStatus,
  MANUAL_JOURNAL_TYPES,
  ManualJournalType,
  SOURCE_MODULES,
  SourceModule,
} from '../types/accounting';

export interface IJournalLine {
  _id?: Types.ObjectId;
  lineNumber: number;
  accountId: Types.ObjectId;
  accountCode: string;
  accountName: string;
  narration?: string;
  debitMinor: number;
  creditMinor: number;
  costCenter?: string;
}

export interface IJournalAuditEntry {
  action: string;
  actorId: Types.ObjectId;
  actorName: string;
  actorRole: string;
  notes?: string;
  timestamp: Date;
}

export interface IJournalEntry extends Document {
  companyId: Types.ObjectId;
  branchId: Types.ObjectId;
  bookId: Types.ObjectId;
  periodId: Types.ObjectId;
  journalNumber: string;
  journalDate: Date;
  sourceModule: SourceModule;
  sourceTransactionId?: string;
  idempotencyKey?: string;
  referenceNumber?: string;
  description: string;
  manualJournalType?: ManualJournalType;
  lines: IJournalLine[];
  totalDebitMinor: number;
  totalCreditMinor: number;
  status: JournalStatus;
  createdBy: Types.ObjectId;
  submittedBy?: Types.ObjectId;
  submittedAt?: Date;
  approvedBy?: Types.ObjectId;
  approvedAt?: Date;
  rejectedBy?: Types.ObjectId;
  rejectedAt?: Date;
  rejectionReason?: string;
  postedBy?: Types.ObjectId;
  postedAt?: Date;
  reversalOfJournalId?: Types.ObjectId;
  reversedByJournalId?: Types.ObjectId;
  reversalReason?: string;
  attachments: string[];
  auditHistory: IJournalAuditEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const JournalLineSchema = new Schema<IJournalLine>(
  {
    lineNumber: { type: Number, required: true, min: 1 },
    accountId: { type: Schema.Types.ObjectId, ref: 'Account', required: true },
    accountCode: { type: String, required: true },
    accountName: { type: String, required: true },
    narration: { type: String, trim: true },
    debitMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: 'debitMinor must be a safe integer',
      },
    },
    creditMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: 'creditMinor must be a safe integer',
      },
    },
    costCenter: { type: String, trim: true },
  },
  { _id: true }
);

const JournalAuditSchema = new Schema<IJournalAuditEntry>(
  {
    action: { type: String, required: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    actorName: { type: String, required: true },
    actorRole: { type: String, required: true },
    notes: { type: String },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const JournalEntrySchema = new Schema<IJournalEntry>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    bookId: { type: Schema.Types.ObjectId, ref: 'AccountingBook', required: true, index: true },
    periodId: { type: Schema.Types.ObjectId, ref: 'AccountingPeriod', required: true, index: true },
    journalNumber: { type: String, required: true, trim: true },
    journalDate: { type: Date, required: true, index: true },
    sourceModule: { type: String, enum: SOURCE_MODULES, required: true, default: 'MANUAL' },
    sourceTransactionId: { type: String, trim: true },
    idempotencyKey: { type: String, trim: true },
    referenceNumber: { type: String, trim: true },
    description: { type: String, required: true, trim: true },
    manualJournalType: { type: String, enum: MANUAL_JOURNAL_TYPES },
    lines: { type: [JournalLineSchema], required: true },
    totalDebitMinor: {
      type: Number,
      required: true,
      validate: { validator: Number.isSafeInteger, message: 'totalDebitMinor must be integer' },
    },
    totalCreditMinor: {
      type: Number,
      required: true,
      validate: { validator: Number.isSafeInteger, message: 'totalCreditMinor must be integer' },
    },
    status: { type: String, enum: JOURNAL_STATUSES, required: true, default: 'DRAFT', index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    submittedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    submittedAt: { type: Date },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },
    rejectedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    rejectedAt: { type: Date },
    rejectionReason: { type: String, trim: true },
    postedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    postedAt: { type: Date },
    reversalOfJournalId: { type: Schema.Types.ObjectId, ref: 'JournalEntry' },
    reversedByJournalId: { type: Schema.Types.ObjectId, ref: 'JournalEntry' },
    reversalReason: { type: String, trim: true },
    attachments: { type: [String], default: [] },
    auditHistory: { type: [JournalAuditSchema], default: [] },
  },
  { timestamps: true }
);

JournalEntrySchema.index({ bookId: 1, journalNumber: 1 }, { unique: true });
JournalEntrySchema.index(
  { bookId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);
JournalEntrySchema.index({ bookId: 1, status: 1, journalDate: 1 });
JournalEntrySchema.index({ 'lines.accountId': 1, status: 1 });

// Immutability enforcement on posted/reversed journals
JournalEntrySchema.pre('save', function (next) {
  if (!this.isNew) {
    const protectedPaths = [
      'lines',
      'totalDebitMinor',
      'totalCreditMinor',
      'journalDate',
      'journalNumber',
      'periodId',
      'companyId',
      'bookId',
    ];
    // If document was already posted or reversed before this save, forbid mutating financial fields
    const wasPostedOrReversed = (this as unknown as { _wasPosted?: boolean })._wasPosted;
    if (wasPostedOrReversed) {
      for (const path of protectedPaths) {
        if (this.isModified(path)) {
          return next(new Error(`Posted journal entries are immutable: cannot modify "${path}"`));
        }
      }
    }
  }
  next();
});

JournalEntrySchema.post('init', function (doc) {
  if (doc.status === 'POSTED' || doc.status === 'REVERSED') {
    (doc as unknown as { _wasPosted?: boolean })._wasPosted = true;
  }
});

JournalEntrySchema.pre('deleteOne', { document: true, query: false }, function (next) {
  if (this.status === 'POSTED' || this.status === 'REVERSED') {
    return next(new Error('Posted or reversed journal entries cannot be deleted'));
  }
  next();
});

export const JournalEntry = mongoose.model<IJournalEntry>('JournalEntry', JournalEntrySchema);

