import mongoose, { Document, Schema, Types } from 'mongoose';

export interface ICutoverRow {
  rowIndex: number;
  legacyCode: string;
  legacyName: string;
  category:
    | 'ACCOUNT'
    | 'CASH_BANK'
    | 'CUSTOMER_AR'
    | 'SUPPLIER_AP'
    | 'INVENTORY'
    | 'FIXED_ASSET'
    | 'LOAN'
    | 'CAPITAL_RETAINED'
    | 'TAX';
  subledgerEntityName?: string;
  targetAccountId?: Types.ObjectId | null;
  targetAccountCode?: string;
  debitMinor: number;
  creditMinor: number;
  reference?: string;
  dueDate?: Date;
  notes?: string;
  errors: string[];
}

export interface ICutoverSession extends Document {
  companyId: Types.ObjectId;
  branchId: Types.ObjectId;
  bookId: Types.ObjectId;
  cutoverDate: Date;
  stage: number; // 1..9
  status:
    | 'PREPARED'
    | 'UPLOADED'
    | 'MAPPED'
    | 'VALIDATED'
    | 'APPROVED'
    | 'POSTED'
    | 'COMPLETED'
    | 'FAILED';
  rows: ICutoverRow[];
  totalDebitMinor: number;
  totalCreditMinor: number;
  validationErrors: string[];
  isBalanced: boolean;
  approvedBy?: Types.ObjectId;
  approvedAt?: Date;
  postedBy?: Types.ObjectId;
  postedAt?: Date;
  openingJournalId?: Types.ObjectId;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const CutoverRowSchema = new Schema<ICutoverRow>(
  {
    rowIndex: { type: Number, required: true },
    legacyCode: { type: String, required: true, trim: true },
    legacyName: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: [
        'ACCOUNT',
        'CASH_BANK',
        'CUSTOMER_AR',
        'SUPPLIER_AP',
        'INVENTORY',
        'FIXED_ASSET',
        'LOAN',
        'CAPITAL_RETAINED',
        'TAX',
      ],
      default: 'ACCOUNT',
    },
    subledgerEntityName: { type: String, trim: true },
    targetAccountId: { type: Schema.Types.ObjectId, ref: 'Account', default: null },
    targetAccountCode: { type: String, trim: true },
    debitMinor: { type: Number, required: true, min: 0, default: 0 },
    creditMinor: { type: Number, required: true, min: 0, default: 0 },
    reference: { type: String, trim: true },
    dueDate: { type: Date },
    notes: { type: String, trim: true },
    errors: { type: [String], default: [] },
  },
  { _id: false, suppressReservedKeysWarning: true }
);

const CutoverSessionSchema = new Schema<ICutoverSession>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true },
    bookId: { type: Schema.Types.ObjectId, ref: 'AccountingBook', required: true, index: true },
    cutoverDate: { type: Date, required: true },
    stage: { type: Number, min: 1, max: 9, default: 1 },
    status: {
      type: String,
      enum: ['PREPARED', 'UPLOADED', 'MAPPED', 'VALIDATED', 'APPROVED', 'POSTED', 'COMPLETED', 'FAILED'],
      default: 'PREPARED',
    },
    rows: { type: [CutoverRowSchema], default: [] },
    totalDebitMinor: { type: Number, default: 0 },
    totalCreditMinor: { type: Number, default: 0 },
    validationErrors: { type: [String], default: [] },
    isBalanced: { type: Boolean, default: false },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },
    postedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    postedAt: { type: Date },
    openingJournalId: { type: Schema.Types.ObjectId, ref: 'JournalEntry' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export const CutoverSession = mongoose.model<ICutoverSession>('CutoverSession', CutoverSessionSchema);

