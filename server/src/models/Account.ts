import mongoose, { Document, Schema, Types } from 'mongoose';
import {
  ACCOUNT_CLASSIFICATIONS,
  AccountClassification,
  NORMAL_BALANCES,
  NormalBalance,
} from '../types/accounting';

export interface IAccount extends Document {
  companyId: Types.ObjectId;
  bookId: Types.ObjectId;
  code: string;
  name: string;
  classification: AccountClassification;
  accountType: string;
  parentId?: Types.ObjectId | null;
  normalBalance: NormalBalance;
  description?: string;
  currencyCode?: string;
  isActive: boolean;
  isPosting: boolean;
  isSystem: boolean;
  systemKey?: string;
  isContra: boolean;
  level: number;
  cashFlowCategory?: 'OPERATING' | 'INVESTING' | 'FINANCING' | 'NONE';
  createdBy: Types.ObjectId;
  updatedBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const AccountSchema = new Schema<IAccount>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    bookId: { type: Schema.Types.ObjectId, ref: 'AccountingBook', required: true, index: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    classification: { type: String, enum: ACCOUNT_CLASSIFICATIONS, required: true },
    accountType: { type: String, required: true, trim: true },
    parentId: { type: Schema.Types.ObjectId, ref: 'Account', default: null },
    normalBalance: { type: String, enum: NORMAL_BALANCES, required: true },
    description: { type: String, trim: true },
    currencyCode: { type: String, uppercase: true, trim: true },
    isActive: { type: Boolean, default: true },
    isPosting: { type: Boolean, default: true },
    isSystem: { type: Boolean, default: false },
    systemKey: { type: String, trim: true },
    isContra: { type: Boolean, default: false },
    level: { type: Number, default: 0, min: 0 },
    cashFlowCategory: {
      type: String,
      enum: ['OPERATING', 'INVESTING', 'FINANCING', 'NONE'],
      default: 'OPERATING',
    },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

AccountSchema.index({ bookId: 1, code: 1 }, { unique: true });
AccountSchema.index({ bookId: 1, parentId: 1 });
AccountSchema.index({ bookId: 1, classification: 1, isActive: 1, isPosting: 1 });

export const Account = mongoose.model<IAccount>('Account', AccountSchema);

