import mongoose, { Document, Schema, Types } from 'mongoose';

export interface ICustomer extends Document {
  companyId: Types.ObjectId;
  code: string;
  name: string;
  email?: string;
  phone?: string;
  address?: string;
  creditLimitMinor: number;
  isActive: boolean;
}

const CustomerSchema = new Schema<ICustomer>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, trim: true },
    phone: { type: String, trim: true },
    address: { type: String, trim: true },
    creditLimitMinor: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);
CustomerSchema.index({ companyId: 1, code: 1 }, { unique: true });
export const Customer = mongoose.model<ICustomer>('Customer', CustomerSchema);

export interface ISupplier extends Document {
  companyId: Types.ObjectId;
  code: string;
  name: string;
  email?: string;
  phone?: string;
  address?: string;
  isActive: boolean;
}

const SupplierSchema = new Schema<ISupplier>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, trim: true },
    phone: { type: String, trim: true },
    address: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);
SupplierSchema.index({ companyId: 1, code: 1 }, { unique: true });
export const Supplier = mongoose.model<ISupplier>('Supplier', SupplierSchema);

export interface IInventoryItem extends Document {
  companyId: Types.ObjectId;
  sku: string;
  name: string;
  unitCostMinor: number;
  unitPriceMinor: number;
  quantityOnHand: number;
  isActive: boolean;
}

const InventoryItemSchema = new Schema<IInventoryItem>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    sku: { type: String, required: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    unitCostMinor: { type: Number, required: true, min: 0 },
    unitPriceMinor: { type: Number, required: true, min: 0 },
    quantityOnHand: { type: Number, required: true, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);
InventoryItemSchema.index({ companyId: 1, sku: 1 }, { unique: true });
export const InventoryItem = mongoose.model<IInventoryItem>('InventoryItem', InventoryItemSchema);

export type AccountingSyncStatus = 'NOT_POSTED' | 'POSTED' | 'FAILED' | 'REVERSED';

export interface ISalesInvoice extends Document {
  companyId: Types.ObjectId;
  branchId: Types.ObjectId;
  invoiceNumber: string;
  customerId: Types.ObjectId;
  customerName: string;
  invoiceDate: Date;
  dueDate: Date;
  lines: Array<{
    itemId?: Types.ObjectId;
    description: string;
    qty: number;
    unitPriceMinor: number;
    unitCostMinor: number;
    taxRatePercent: number;
    lineNetMinor: number;
    lineTaxMinor: number;
  }>;
  subtotalMinor: number;
  taxMinor: number;
  totalMinor: number;
  paidMinor: number;
  status: 'DRAFT' | 'POSTED' | 'PARTIALLY_PAID' | 'PAID' | 'RETURNED' | 'CANCELLED';
  journalId?: Types.ObjectId;
  cogsJournalId?: Types.ObjectId;
  returnJournalId?: Types.ObjectId;
  accountingStatus: AccountingSyncStatus;
  accountingError?: string;
  createdBy: Types.ObjectId;
  cancelledBy?: Types.ObjectId;
  cancelledAt?: Date;
  cancellationReason?: string;
}

const SalesInvoiceSchema = new Schema<ISalesInvoice>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true },
    invoiceNumber: { type: String, required: true, trim: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
    customerName: { type: String, required: true },
    invoiceDate: { type: Date, required: true },
    dueDate: { type: Date, required: true },
    lines: [
      {
        itemId: { type: Schema.Types.ObjectId, ref: 'InventoryItem' },
        description: { type: String, required: true },
        qty: { type: Number, required: true, min: 1 },
        unitPriceMinor: { type: Number, required: true, min: 0 },
        unitCostMinor: { type: Number, default: 0, min: 0 },
        taxRatePercent: { type: Number, default: 0, min: 0 },
        lineNetMinor: { type: Number, required: true },
        lineTaxMinor: { type: Number, required: true },
      },
    ],
    subtotalMinor: { type: Number, required: true },
    taxMinor: { type: Number, required: true },
    totalMinor: { type: Number, required: true },
    paidMinor: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['DRAFT', 'POSTED', 'PARTIALLY_PAID', 'PAID', 'RETURNED', 'CANCELLED'],
      default: 'DRAFT',
    },
    journalId: { type: Schema.Types.ObjectId, ref: 'JournalEntry' },
    cogsJournalId: { type: Schema.Types.ObjectId, ref: 'JournalEntry' },
    returnJournalId: { type: Schema.Types.ObjectId, ref: 'JournalEntry' },
    accountingStatus: {
      type: String,
      enum: ['NOT_POSTED', 'POSTED', 'FAILED', 'REVERSED'],
      default: 'NOT_POSTED',
    },
    accountingError: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    cancelledBy: { type: Schema.Types.ObjectId, ref: 'User' },
    cancelledAt: { type: Date },
    cancellationReason: { type: String, trim: true },
  },
  { timestamps: true }
);
SalesInvoiceSchema.index({ companyId: 1, invoiceNumber: 1 }, { unique: true });
export const SalesInvoice = mongoose.model<ISalesInvoice>('SalesInvoice', SalesInvoiceSchema);

export interface ICustomerReceipt extends Document {
  companyId: Types.ObjectId;
  branchId: Types.ObjectId;
  receiptNumber: string;
  customerId: Types.ObjectId;
  invoiceId: Types.ObjectId;
  receiptDate: Date;
  paymentMethod: 'CASH' | 'BANK';
  depositAccountId?: Types.ObjectId;
  amountMinor: number;
  status: 'POSTED' | 'REVERSED';
  journalId?: Types.ObjectId;
  accountingStatus: AccountingSyncStatus;
  accountingError?: string;
  createdBy: Types.ObjectId;
}

const CustomerReceiptSchema = new Schema<ICustomerReceipt>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true },
    receiptNumber: { type: String, required: true, trim: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
    invoiceId: { type: Schema.Types.ObjectId, ref: 'SalesInvoice', required: true },
    receiptDate: { type: Date, required: true },
    paymentMethod: { type: String, enum: ['CASH', 'BANK'], required: true },
    depositAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
    amountMinor: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ['POSTED', 'REVERSED'], default: 'POSTED' },
    journalId: { type: Schema.Types.ObjectId, ref: 'JournalEntry' },
    accountingStatus: {
      type: String,
      enum: ['NOT_POSTED', 'POSTED', 'FAILED', 'REVERSED'],
      default: 'NOT_POSTED',
    },
    accountingError: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);
CustomerReceiptSchema.index({ companyId: 1, receiptNumber: 1 }, { unique: true });
export const CustomerReceipt = mongoose.model<ICustomerReceipt>(
  'CustomerReceipt',
  CustomerReceiptSchema
);

export interface IPurchaseBill extends Document {
  companyId: Types.ObjectId;
  branchId: Types.ObjectId;
  billNumber: string;
  supplierId: Types.ObjectId;
  supplierName: string;
  billDate: Date;
  dueDate: Date;
  lines: Array<{
    itemId?: Types.ObjectId;
    description: string;
    qty: number;
    unitCostMinor: number;
    taxRatePercent: number;
    lineNetMinor: number;
    lineTaxMinor: number;
    postToInventory: boolean;
  }>;
  subtotalMinor: number;
  taxMinor: number;
  totalMinor: number;
  paidMinor: number;
  status: 'DRAFT' | 'POSTED' | 'PARTIALLY_PAID' | 'PAID' | 'RETURNED';
  journalId?: Types.ObjectId;
  returnJournalId?: Types.ObjectId;
  accountingStatus: AccountingSyncStatus;
  accountingError?: string;
  createdBy: Types.ObjectId;
}

const PurchaseBillSchema = new Schema<IPurchaseBill>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true },
    billNumber: { type: String, required: true, trim: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', required: true },
    supplierName: { type: String, required: true },
    billDate: { type: Date, required: true },
    dueDate: { type: Date, required: true },
    lines: [
      {
        itemId: { type: Schema.Types.ObjectId, ref: 'InventoryItem' },
        description: { type: String, required: true },
        qty: { type: Number, required: true, min: 1 },
        unitCostMinor: { type: Number, required: true, min: 0 },
        taxRatePercent: { type: Number, default: 0, min: 0 },
        lineNetMinor: { type: Number, required: true },
        lineTaxMinor: { type: Number, required: true },
        postToInventory: { type: Boolean, default: true },
      },
    ],
    subtotalMinor: { type: Number, required: true },
    taxMinor: { type: Number, required: true },
    totalMinor: { type: Number, required: true },
    paidMinor: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['DRAFT', 'POSTED', 'PARTIALLY_PAID', 'PAID', 'RETURNED'],
      default: 'DRAFT',
    },
    journalId: { type: Schema.Types.ObjectId, ref: 'JournalEntry' },
    returnJournalId: { type: Schema.Types.ObjectId, ref: 'JournalEntry' },
    accountingStatus: {
      type: String,
      enum: ['NOT_POSTED', 'POSTED', 'FAILED', 'REVERSED'],
      default: 'NOT_POSTED',
    },
    accountingError: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);
PurchaseBillSchema.index({ companyId: 1, billNumber: 1 }, { unique: true });
export const PurchaseBill = mongoose.model<IPurchaseBill>('PurchaseBill', PurchaseBillSchema);

export interface ISupplierPayment extends Document {
  companyId: Types.ObjectId;
  branchId: Types.ObjectId;
  paymentNumber: string;
  supplierId: Types.ObjectId;
  billId: Types.ObjectId;
  paymentDate: Date;
  paymentMethod: 'CASH' | 'BANK';
  paymentAccountId?: Types.ObjectId;
  amountMinor: number;
  status: 'POSTED' | 'REVERSED';
  journalId?: Types.ObjectId;
  accountingStatus: AccountingSyncStatus;
  accountingError?: string;
  createdBy: Types.ObjectId;
}

const SupplierPaymentSchema = new Schema<ISupplierPayment>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true },
    paymentNumber: { type: String, required: true, trim: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', required: true },
    billId: { type: Schema.Types.ObjectId, ref: 'PurchaseBill', required: true },
    paymentDate: { type: Date, required: true },
    paymentMethod: { type: String, enum: ['CASH', 'BANK'], required: true },
    paymentAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
    amountMinor: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ['POSTED', 'REVERSED'], default: 'POSTED' },
    journalId: { type: Schema.Types.ObjectId, ref: 'JournalEntry' },
    accountingStatus: {
      type: String,
      enum: ['NOT_POSTED', 'POSTED', 'FAILED', 'REVERSED'],
      default: 'NOT_POSTED',
    },
    accountingError: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);
SupplierPaymentSchema.index({ companyId: 1, paymentNumber: 1 }, { unique: true });
export const SupplierPayment = mongoose.model<ISupplierPayment>(
  'SupplierPayment',
  SupplierPaymentSchema
);

export interface IExpenseVoucher extends Document {
  companyId: Types.ObjectId;
  branchId: Types.ObjectId;
  voucherNumber: string;
  expenseDate: Date;
  payee: string;
  description: string;
  expenseAccountId?: Types.ObjectId;
  paymentMethod: 'CASH' | 'BANK';
  paymentAccountId?: Types.ObjectId;
  amountMinor: number;
  status: 'POSTED' | 'REVERSED';
  journalId?: Types.ObjectId;
  accountingStatus: AccountingSyncStatus;
  createdBy: Types.ObjectId;
}

const ExpenseVoucherSchema = new Schema<IExpenseVoucher>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true },
    voucherNumber: { type: String, required: true, trim: true },
    expenseDate: { type: Date, required: true },
    payee: { type: String, required: true },
    description: { type: String, required: true },
    expenseAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
    paymentMethod: { type: String, enum: ['CASH', 'BANK'], required: true },
    paymentAccountId: { type: Schema.Types.ObjectId, ref: 'Account' },
    amountMinor: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ['POSTED', 'REVERSED'], default: 'POSTED' },
    journalId: { type: Schema.Types.ObjectId, ref: 'JournalEntry' },
    accountingStatus: {
      type: String,
      enum: ['NOT_POSTED', 'POSTED', 'FAILED', 'REVERSED'],
      default: 'NOT_POSTED',
    },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);
ExpenseVoucherSchema.index({ companyId: 1, voucherNumber: 1 }, { unique: true });
export const ExpenseVoucher = mongoose.model<IExpenseVoucher>(
  'ExpenseVoucher',
  ExpenseVoucherSchema
);

export interface IFixedAsset extends Document {
  companyId: Types.ObjectId;
  branchId: Types.ObjectId;
  assetCode: string;
  name: string;
  purchaseDate: Date;
  costMinor: number;
  salvageValueMinor: number;
  usefulLifeMonths: number;
  accumulatedDepreciationMinor: number;
  status: 'ACTIVE' | 'DISPOSED';
  purchaseJournalId?: Types.ObjectId;
  createdBy: Types.ObjectId;
}

const FixedAssetSchema = new Schema<IFixedAsset>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true },
    assetCode: { type: String, required: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    purchaseDate: { type: Date, required: true },
    costMinor: { type: Number, required: true, min: 1 },
    salvageValueMinor: { type: Number, default: 0, min: 0 },
    usefulLifeMonths: { type: Number, required: true, min: 1 },
    accumulatedDepreciationMinor: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ['ACTIVE', 'DISPOSED'], default: 'ACTIVE' },
    purchaseJournalId: { type: Schema.Types.ObjectId, ref: 'JournalEntry' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);
FixedAssetSchema.index({ companyId: 1, assetCode: 1 }, { unique: true });
export const FixedAsset = mongoose.model<IFixedAsset>('FixedAsset', FixedAssetSchema);

