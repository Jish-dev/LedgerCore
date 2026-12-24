export interface OverviewWidgetsPref {
  showPrimaryKpis: boolean;
  showLiquidBalances: boolean;
  showStatusAndQueues: boolean;
  showIntegrity: boolean;
  showRecentJournals: boolean;
}

export interface ChartPreferences {
  palette: 'ocean' | 'emerald' | 'sunset' | 'violet' | 'mono' | 'accent';
  barStyle: 'pill' | 'rounded' | 'sharp';
  lineStyle: 'smooth' | 'straight';
  fillStyle: 'gradient' | 'solid';
  showGrid: boolean;
  showValues: boolean;
  showInsights: boolean;
}

export interface UserPreferences {
  theme: 'light' | 'dark';
  accentColor: string;
  compactSidebar: boolean;
  sidebarStyle: 'match' | 'dark' | 'light';
  density: 'compact' | 'comfortable' | 'spacious';
  borderRadius: 'sharp' | 'rounded' | 'pill';
  fontFamily: 'inter' | 'system' | 'mono';
  cardStyle: 'bordered' | 'elevated' | 'flat';
  brandTitle: string;
  brandSubtitle: string;
  brandMark: string;
  hiddenNavPaths: string[];
  overviewWidgets: OverviewWidgetsPref;
  chartStyle?: ChartPreferences;
  language?: 'en' | 'ar';
}

export interface UserInfo {
  id: string;
  name: string;
  email: string;
  phone?: string;
  jobTitle?: string;
  role: string;
  companyId: string;
  allowedBranchIds: string[];
  preferences?: UserPreferences;
  permissions: string[];
}

export interface CompanyInfo {
  _id: string;
  code: string;
  name: string;
  baseCurrency: string;
  fiscalYearStartMonth: number;
}

export interface BranchInfo {
  _id: string;
  code: string;
  name: string;
  isHeadOffice: boolean;
}

export interface CurrencyInfo {
  _id: string;
  code: string;
  name: string;
  symbol: string;
  precision: number;
}

export interface ErpContextData {
  company: CompanyInfo;
  branches: BranchInfo[];
  currencies: CurrencyInfo[];
}

export interface AccountItem {
  _id: string;
  code: string;
  name: string;
  classification: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE';
  accountType: string;
  parentId: string | null;
  normalBalance: 'DEBIT' | 'CREDIT';
  description?: string;
  currencyCode?: string;
  isActive: boolean;
  isPosting: boolean;
  isSystem: boolean;
  isContra: boolean;
  level: number;
  cashFlowCategory?: string;
  debitTotalMinor: number;
  creditTotalMinor: number;
  balanceMinor: number;
  children?: AccountItem[];
}

export interface JournalLineItem {
  _id?: string;
  lineNumber: number;
  accountId: string;
  accountCode: string;
  accountName: string;
  narration?: string;
  debitMinor: number;
  creditMinor: number;
  costCenter?: string;
}

export interface JournalItem {
  _id: string;
  journalNumber: string;
  journalDate: string;
  sourceModule: string;
  sourceTransactionId?: string;
  referenceNumber?: string;
  description: string;
  manualJournalType?: string;
  lines: JournalLineItem[];
  totalDebitMinor: number;
  totalCreditMinor: number;
  status: 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'POSTED' | 'REJECTED' | 'REVERSED';
  branchId: { _id: string; code: string; name: string } | string;
  periodId: { _id: string; name: string; status: string } | string;
  createdBy?: { _id: string; name: string; email: string } | string;
  approvedBy?: { _id: string; name: string; email: string } | string;
  postedBy?: { _id: string; name: string; email: string } | string;
  postedAt?: string;
  reversalOfJournalId?: string;
  reversedByJournalId?: string;
  reversalReason?: string;
  auditHistory: Array<{
    action: string;
    actorName: string;
    actorRole: string;
    notes?: string;
    timestamp: string;
  }>;
  createdAt: string;
}

export interface AccountingPeriodItem {
  _id: string;
  financialYearId: string;
  periodNumber: number;
  name: string;
  startDate: string;
  endDate: string;
  status: 'UPCOMING' | 'OPEN' | 'CLOSED' | 'LOCKED';
  reopenReason?: string;
  history: Array<{
    action: string;
    actorName: string;
    reason?: string;
    timestamp: string;
  }>;
}

export interface FinancialYearItem {
  _id: string;
  name: string;
  code: string;
  startDate: string;
  endDate: string;
  status: 'OPEN' | 'CLOSED';
}

