export const USER_ROLES = [
  'ACCOUNTING_ADMIN',
  'ACCOUNTANT',
  'JOURNAL_CREATOR',
  'JOURNAL_APPROVER',
  'POSTING_USER',
  'AUDITOR',
  'READ_ONLY',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const PERMISSIONS = [
  'BOOK_INIT',
  'BOOK_SETTINGS_EDIT',
  'COA_VIEW',
  'COA_MANAGE',
  'JOURNAL_VIEW',
  'JOURNAL_CREATE',
  'JOURNAL_SUBMIT',
  'JOURNAL_APPROVE',
  'JOURNAL_POST',
  'JOURNAL_REVERSE',
  'PERIOD_VIEW',
  'PERIOD_MANAGE',
  'PERIOD_REOPEN',
  'REPORT_VIEW',
  'REPORT_EXPORT',
  'RECONCILE_MANAGE',
  'CUTOVER_MANAGE',
  'ERP_TX_MANAGE',
  'AUDIT_VIEW',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<UserRole, ReadonlySet<Permission>> = {
  ACCOUNTING_ADMIN: new Set(PERMISSIONS),
  ACCOUNTANT: new Set([
    'COA_VIEW',
    'COA_MANAGE',
    'JOURNAL_VIEW',
    'JOURNAL_CREATE',
    'JOURNAL_SUBMIT',
    'JOURNAL_APPROVE',
    'JOURNAL_POST',
    'JOURNAL_REVERSE',
    'PERIOD_VIEW',
    'PERIOD_MANAGE',
    'REPORT_VIEW',
    'REPORT_EXPORT',
    'RECONCILE_MANAGE',
    'CUTOVER_MANAGE',
    'ERP_TX_MANAGE',
    'AUDIT_VIEW',
  ]),
  JOURNAL_CREATOR: new Set([
    'COA_VIEW',
    'JOURNAL_VIEW',
    'JOURNAL_CREATE',
    'JOURNAL_SUBMIT',
    'PERIOD_VIEW',
    'REPORT_VIEW',
    'ERP_TX_MANAGE',
  ]),
  JOURNAL_APPROVER: new Set([
    'COA_VIEW',
    'JOURNAL_VIEW',
    'JOURNAL_APPROVE',
    'PERIOD_VIEW',
    'REPORT_VIEW',
    'AUDIT_VIEW',
  ]),
  POSTING_USER: new Set([
    'COA_VIEW',
    'JOURNAL_VIEW',
    'JOURNAL_POST',
    'PERIOD_VIEW',
    'REPORT_VIEW',
    'ERP_TX_MANAGE',
  ]),
  AUDITOR: new Set([
    'COA_VIEW',
    'JOURNAL_VIEW',
    'PERIOD_VIEW',
    'REPORT_VIEW',
    'REPORT_EXPORT',
    'AUDIT_VIEW',
  ]),
  READ_ONLY: new Set([
    'COA_VIEW',
    'JOURNAL_VIEW',
    'PERIOD_VIEW',
    'REPORT_VIEW',
  ]),
};

export const ACCOUNT_CLASSIFICATIONS = [
  'ASSET',
  'LIABILITY',
  'EQUITY',
  'REVENUE',
  'EXPENSE',
] as const;
export type AccountClassification = (typeof ACCOUNT_CLASSIFICATIONS)[number];

export const NORMAL_BALANCES = ['DEBIT', 'CREDIT'] as const;
export type NormalBalance = (typeof NORMAL_BALANCES)[number];

export const CLASSIFICATION_NORMAL_BALANCE: Record<AccountClassification, NormalBalance> = {
  ASSET: 'DEBIT',
  EXPENSE: 'DEBIT',
  LIABILITY: 'CREDIT',
  EQUITY: 'CREDIT',
  REVENUE: 'CREDIT',
};

export const JOURNAL_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'POSTED',
  'REJECTED',
  'REVERSED',
] as const;
export type JournalStatus = (typeof JOURNAL_STATUSES)[number];

/** Both POSTED and REVERSED entries remain in the posted ledger; a REVERSED entry is offset by its POSTED reversal entry. */
export const POSTED_LEDGER_STATUSES: readonly JournalStatus[] = ['POSTED', 'REVERSED'];

export const PERIOD_STATUSES = ['UPCOMING', 'OPEN', 'CLOSED', 'LOCKED'] as const;
export type PeriodStatus = (typeof PERIOD_STATUSES)[number];

export const SOURCE_MODULES = [
  'MANUAL',
  'SALES_INVOICE',
  'CUSTOMER_RECEIPT',
  'PURCHASE_BILL',
  'SUPPLIER_PAYMENT',
  'INVENTORY_COGS',
  'EXPENSE',
  'DEPRECIATION',
  'SALES_RETURN',
  'PURCHASE_RETURN',
  'BANK_RECONCILIATION',
  'OPENING_BALANCE',
  'YEAR_END_CLOSE',
  'REVERSAL',
  'BANK_TRANSFER',
  'FIXED_ASSET',
] as const;
export type SourceModule = (typeof SOURCE_MODULES)[number];

export const MANUAL_JOURNAL_TYPES = [
  'GENERAL_ADJUSTMENT',
  'DEPRECIATION',
  'ACCRUED_EXPENSE',
  'OUTSTANDING_EXPENSE',
  'PREPAID_EXPENSE',
  'PROVISION',
  'ACCOUNT_TRANSFER',
  'CORRECTION',
  'OPENING_BALANCE_ADJUSTMENT',
  'RECLASSIFICATION',
] as const;
export type ManualJournalType = (typeof MANUAL_JOURNAL_TYPES)[number];

export const DEFAULT_MAPPING_KEYS = [
  'cashAccountId',
  'bankAccountId',
  'salesRevenueAccountId',
  'accountsReceivableAccountId',
  'accountsPayableAccountId',
  'inventoryAccountId',
  'cogsAccountId',
  'expenseAccountId',
  'taxPayableAccountId',
  'taxReceivableAccountId',
  'retainedEarningsAccountId',
  'openingBalanceClearingAccountId',
  'roundingAdjustmentAccountId',
  'fxGainAccountId',
  'fxLossAccountId',
  'depreciationExpenseAccountId',
  'accumulatedDepreciationAccountId',
  'salesReturnAccountId',
] as const;
export type DefaultMappingKey = (typeof DEFAULT_MAPPING_KEYS)[number];

