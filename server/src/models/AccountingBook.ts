import mongoose, { Document, Schema, Types } from 'mongoose';
import { USER_ROLES, UserRole } from '../types/accounting';

export interface IDefaultMappings {
  cashAccountId?: Types.ObjectId;
  bankAccountId?: Types.ObjectId;
  salesRevenueAccountId?: Types.ObjectId;
  accountsReceivableAccountId?: Types.ObjectId;
  accountsPayableAccountId?: Types.ObjectId;
  inventoryAccountId?: Types.ObjectId;
  cogsAccountId?: Types.ObjectId;
  expenseAccountId?: Types.ObjectId;
  taxPayableAccountId?: Types.ObjectId;
  taxReceivableAccountId?: Types.ObjectId;
  retainedEarningsAccountId?: Types.ObjectId;
  openingBalanceClearingAccountId?: Types.ObjectId;
  roundingAdjustmentAccountId?: Types.ObjectId;
  fxGainAccountId?: Types.ObjectId;
  fxLossAccountId?: Types.ObjectId;
  depreciationExpenseAccountId?: Types.ObjectId;
  accumulatedDepreciationAccountId?: Types.ObjectId;
  salesReturnAccountId?: Types.ObjectId;
}

export interface IPostingSettings {
  autoPostSystemJournals: boolean;
  requireManualJournalApproval: boolean;
  allowBackdatedPosting: boolean;
  restrictClosedPeriodPosting: boolean;
  journalNumberPrefix: string;
  journalNumberPadding: number;
  approvalRoles: UserRole[];
  reversalRoles: UserRole[];
}

export interface IAccountingBook extends Document {
  companyId: Types.ObjectId;
  bookName: string;
  baseCurrency: string;
  currencyPrecision: number;
  baseCurrencyExchangeRate?: number;
  previousBaseCurrency?: string;
  financialYearStartMonth: number;
  initialFinancialYearLabel: string;
  fyStartDate: Date;
  fyEndDate: Date;
  accountingMethod: 'ACCRUAL' | 'CASH';
  dateFormat: string;
  roundingMode: 'HALF_UP' | 'HALF_EVEN';
  defaultMappings: IDefaultMappings;
  postingSettings: IPostingSettings;
  status: 'ACTIVE' | 'ARCHIVED';
  cutoverCompleted: boolean;
  cutoverDate?: Date;
  createdBy: Types.ObjectId;
  updatedBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const DefaultMappingsSchema = new Schema<IDefaultMappings>(
  {
    cashAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
    bankAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
    salesRevenueAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
    accountsReceivableAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
    accountsPayableAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
    inventoryAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
    cogsAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
    expenseAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
    taxPayableAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
    taxReceivableAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
    retainedEarningsAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
    openingBalanceClearingAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
    roundingAdjustmentAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
    fxGainAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
    fxLossAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
    depreciationExpenseAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
    accumulatedDepreciationAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
    salesReturnAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
  },
  { _id: false }
);

const PostingSettingsSchema = new Schema<IPostingSettings>(
  {
    autoPostSystemJournals: { type: Boolean, default: true },
    requireManualJournalApproval: { type: Boolean, default: true },
    allowBackdatedPosting: { type: Boolean, default: true },
    restrictClosedPeriodPosting: { type: Boolean, default: true },
    journalNumberPrefix: { type: String, default: 'JRN', uppercase: true, trim: true },
    journalNumberPadding: { type: Number, default: 5, min: 3, max: 10 },
    approvalRoles: {
      type: [String],
      enum: USER_ROLES,
      default: ['ACCOUNTING_ADMIN', 'ACCOUNTANT', 'JOURNAL_APPROVER'],
    },
    reversalRoles: {
      type: [String],
      enum: USER_ROLES,
      default: ['ACCOUNTING_ADMIN', 'ACCOUNTANT'],
    },
  },
  { _id: false }
);

const AccountingBookSchema = new Schema<IAccountingBook>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, unique: true },
    bookName: { type: String, required: true, trim: true },
    baseCurrency: { type: String, required: true, uppercase: true, trim: true },
    currencyPrecision: { type: Number, required: true, min: 0, max: 4, default: 2 },
    baseCurrencyExchangeRate: { type: Number, min: 0.000001 },
    previousBaseCurrency: { type: String, uppercase: true, trim: true },
    financialYearStartMonth: { type: Number, required: true, min: 1, max: 12, default: 1 },
    initialFinancialYearLabel: { type: String, required: true, trim: true },
    fyStartDate: { type: Date, required: true },
    fyEndDate: { type: Date, required: true },
    accountingMethod: { type: String, enum: ['ACCRUAL', 'CASH'], default: 'ACCRUAL' },
    dateFormat: { type: String, default: 'YYYY-MM-DD' },
    roundingMode: { type: String, enum: ['HALF_UP', 'HALF_EVEN'], default: 'HALF_UP' },
    defaultMappings: { type: DefaultMappingsSchema, default: () => ({}) },
    postingSettings: { type: PostingSettingsSchema, default: () => ({}) },
    status: { type: String, enum: ['ACTIVE', 'ARCHIVED'], default: 'ACTIVE' },
    cutoverCompleted: { type: Boolean, default: false },
    cutoverDate: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export const AccountingBook = mongoose.model<IAccountingBook>('AccountingBook', AccountingBookSchema);

