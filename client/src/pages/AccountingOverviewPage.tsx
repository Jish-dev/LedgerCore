import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookCheck,
  CheckCircle2,
  Landmark,
  PieChart,
  Plus,
  PlusCircle,
  RefreshCw,
} from 'lucide-react';
import {
  ArcGaugeChart,
  ChartInsightBar,
  ComparisonBar,
  DonutChart,
  HorizontalBarList,
  SmoothWaveChart,
  VerticalBarChart,
} from '../components/Charts';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { tr } from '../utils/i18n';
import { api, extractErrorMessage } from '../services/api';
import { formatDate, formatMoney } from '../utils/money';
import { CURRENCIES } from '../data/currencies';

interface OverviewResponse {
  initialized: boolean;
  book: {
    _id: string;
    bookName: string;
    baseCurrency: string;
    currencyPrecision: number;
    accountingMethod: string;
    initialFinancialYearLabel: string;
    status: string;
    cutoverCompleted: boolean;
  } | null;
  kpis?: {
    totalAssetsMinor: number;
    totalLiabilitiesMinor: number;
    totalEquityMinor: number;
    totalRevenueMinor: number;
    totalExpensesMinor: number;
    netProfitMinor: number;
    cashBalanceMinor: number;
    bankBalanceMinor: number;
    accountsReceivableMinor: number;
    accountsPayableMinor: number;
  };
  periods?: {
    currentPeriod: { name: string; status: string; startDate: string; endDate: string } | null;
    lastClosedPeriod: { name: string; status: string } | null;
  };
  counts?: {
    draftJournals: number;
    postedJournals: number;
    pendingApprovals: number;
    unreconciledTransactions: number;
  };
  recentJournals?: Array<{
    _id: string;
    journalNumber: string;
    journalDate: string;
    sourceModule: string;
    description: string;
    totalDebitMinor: number;
    status: string;
  }>;
  integrity?: {
    trialBalanceBalanced: boolean;
    trialBalanceDifferenceMinor: number;
    balanceSheetBalanced: boolean;
    balanceSheetDifferenceMinor: number;
    unbalancedPostedCount: number;
  };
}

export const AccountingOverviewPage: React.FC = () => {
  const { user, erpContext, can } = useAuth();
  const { prefs, language } = useTheme();
  const widgets = prefs.overviewWidgets;
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [branchId, setBranchId] = useState('');
  const [quickPeriod, setQuickPeriod] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [progressTab, setProgressTab] = useState<'Position' | 'Liquid' | 'P&L' | 'Queues'>('Position');

  const applyQuickPeriod = (period: string) => {
    setQuickPeriod(period);
    const now = new Date();
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    if (!period) {
      setFromDate('');
      setToDate('');
      return;
    }
    const end = new Date(now);
    const start = new Date(now);
    if (period === 'today') {
      // same day
    } else if (period === 'week') {
      start.setDate(now.getDate() - 6);
    } else if (period === 'month') {
      start.setDate(1);
    } else if (period === '30d') {
      start.setDate(now.getDate() - 29);
    } else if (period === 'quarter') {
      const qStart = Math.floor(now.getMonth() / 3) * 3;
      start.setMonth(qStart, 1);
    }
    setFromDate(fmt(start));
    setToDate(fmt(end));
  };

  // Book Initialization Form State
  const [showInitForm, setShowInitForm] = useState(false);
  const [bookName, setBookName] = useState('Primary General Ledger');
  const [baseCurrency, setBaseCurrency] = useState('INR');
  const [fyStartMonth, setFyStartMonth] = useState(1);
  const [accountingMethod, setAccountingMethod] = useState<'ACCRUAL' | 'CASH'>('ACCRUAL');
  const [journalPrefix, setJournalPrefix] = useState('JRN');
  const [initLoading, setInitLoading] = useState(false);

  useEffect(() => {
    if (erpContext?.company?.baseCurrency) {
      setBaseCurrency(erpContext.company.baseCurrency);
    }
    if (erpContext?.company?.fiscalYearStartMonth) {
      setFyStartMonth(erpContext.company.fiscalYearStartMonth);
    }
  }, [erpContext]);

  const loadOverview = async () => {
    setLoading(true);
    setError('');
    try {
      const params: Record<string, string> = {};
      if (branchId) params.branchId = branchId;
      if (fromDate) params.fromDate = fromDate;
      if (toDate) params.toDate = toDate;
      const res = await api.get('/accounting/overview', { params });
      setData(res.data.data);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, [branchId, fromDate, toDate]);

  const handleInitializeBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setInitLoading(true);
    setError('');
    try {
      await api.post('/accounting/books/initialize', {
        bookName,
        baseCurrency,
        financialYearStartMonth: Number(fyStartMonth),
        accountingMethod,
        journalNumberPrefix: journalPrefix,
      });
      setShowInitForm(false);
      await loadOverview();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setInitLoading(false);
    }
  };

  if (loading && !data) {
    return <div className="p-8 text-sm text-slate-500">Loading accounting overview...</div>;
  }

  if (data && !data.initialized) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-8 text-center">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
            <Landmark className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">No accounting book yet</h1>
          <p className="mt-2 text-sm text-slate-600 max-w-lg mx-auto">
            Initialize the company accounting book to generate your default Chart of Accounts,
            configure financial periods, set default posting mappings, and enable double-entry
            accounting.
          </p>

          {error && (
            <div className="mt-4 rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700 text-left">
              {error}
            </div>
          )}

          {can('BOOK_INIT') ? (
            !showInitForm ? (
              <button
                type="button"
                onClick={() => setShowInitForm(true)}
                className="mt-6 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <PlusCircle className="h-4 w-4" />
                Initialize Accounting Book
              </button>
            ) : (
              <form
                onSubmit={handleInitializeBook}
                className="mt-6 text-left border-t border-slate-200 pt-6 grid grid-cols-1 md:grid-cols-2 gap-4"
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Book Name
                  </label>
                  <input
                    required
                    value={bookName}
                    onChange={(e) => setBookName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Base Currency
                  </label>
                  <select
                    value={baseCurrency}
                    onChange={(e) => setBaseCurrency(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {c.name} ({c.symbol})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Financial Year Start Month
                  </label>
                  <select
                    value={fyStartMonth}
                    onChange={(e) => setFyStartMonth(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value={1}>January (Jan–Dec)</option>
                    <option value={4}>April (Apr–Mar)</option>
                    <option value={7}>July (Jul–Jun)</option>
                    <option value={10}>October (Oct–Sep)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Accounting Method
                  </label>
                  <select
                    value={accountingMethod}
                    onChange={(e) => setAccountingMethod(e.target.value as 'ACCRUAL' | 'CASH')}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="ACCRUAL">Accrual Basis</option>
                    <option value="CASH">Cash Basis</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Journal Number Prefix
                  </label>
                  <input
                    required
                    value={journalPrefix}
                    onChange={(e) => setJournalPrefix(e.target.value.toUpperCase())}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
                  />
                </div>
                <div className="md:col-span-2 flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowInitForm(false)}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={initLoading}
                    className="px-5 py-2 rounded-lg bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {initLoading ? 'Initializing...' : 'Create Book, COA & Periods'}
                  </button>
                </div>
              </form>
            )
          ) : (
            <p className="mt-4 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-4 py-2 inline-block">
              Contact an Accounting Administrator to initialize the accounting book.
            </p>
          )}
        </div>
      </div>
    );
  }

  const book = data?.book;
  const kpis = data?.kpis;
  const cur = book?.baseCurrency || 'INR';
  const prec = book?.currencyPrecision ?? 2;
  const isAdmin = user?.role === 'ACCOUNTING_ADMIN';
  const roleLabels: Record<string, string> = {
    ACCOUNTING_ADMIN: 'Administrator',
    ACCOUNTANT: 'Accountant',
    JOURNAL_CREATOR: 'Journal Creator',
    JOURNAL_APPROVER: 'Journal Approver',
    POSTING_USER: 'Posting User',
    AUDITOR: 'Auditor',
    READ_ONLY: 'Read-only User',
  };
  const roleFocus: Record<string, string> = {
    ACCOUNTANT: 'Cash flow, reconciliation, posting, and period operations',
    JOURNAL_CREATOR: 'Create entries, submit journals, and monitor document activity',
    JOURNAL_APPROVER: 'Review submissions and approve workflows',
    POSTING_USER: 'Post approved journals and monitor operational balances',
    AUDITOR: 'Ledger integrity, posted journals, reconciliation, and audit trail',
    READ_ONLY: 'Review financial reports and journal information',
  };
  const roleCards: Array<{ label: string; value: number | string; to: string; tone?: string }> =
    user?.role === 'AUDITOR'
      ? [
          { label: 'Posted Journals', value: data?.counts?.postedJournals ?? 0, to: '/accounting/journals?status=POSTED', tone: 'text-emerald-700' },
          { label: 'Unreconciled Lines', value: data?.counts?.unreconciledTransactions ?? 0, to: '/accounting/reconciliation', tone: 'text-amber-700' },
          { label: 'Trial Balance', value: data?.integrity?.trialBalanceBalanced ? 'Balanced' : 'Review', to: '/accounting/reports', tone: data?.integrity?.trialBalanceBalanced ? 'text-emerald-700' : 'text-rose-700' },
        ]
      : user?.role === 'JOURNAL_APPROVER'
        ? [
            { label: 'Pending Approvals', value: data?.counts?.pendingApprovals ?? 0, to: '/accounting/journals?status=PENDING_APPROVAL', tone: 'text-amber-700' },
            { label: 'Posted Journals', value: data?.counts?.postedJournals ?? 0, to: '/accounting/journals?status=POSTED', tone: 'text-emerald-700' },
            { label: 'Draft Journals', value: data?.counts?.draftJournals ?? 0, to: '/accounting/journals?status=DRAFT' },
          ]
        : user?.role === 'JOURNAL_CREATOR'
          ? [
              { label: 'Draft Journals', value: data?.counts?.draftJournals ?? 0, to: '/accounting/manual-journals', tone: 'text-slate-900' },
              { label: 'Pending Approvals', value: data?.counts?.pendingApprovals ?? 0, to: '/accounting/journals?status=PENDING_APPROVAL', tone: 'text-amber-700' },
              { label: 'Posted Journals', value: data?.counts?.postedJournals ?? 0, to: '/accounting/journals?status=POSTED', tone: 'text-emerald-700' },
            ]
          : user?.role === 'ACCOUNTANT'
            ? [
                { label: 'Cash Balance', value: formatMoney(kpis?.cashBalanceMinor ?? 0, cur, prec), to: '/accounting/reconciliation' },
                { label: 'Bank Balance', value: formatMoney(kpis?.bankBalanceMinor ?? 0, cur, prec), to: '/accounting/reconciliation' },
                { label: 'Pending Approvals', value: data?.counts?.pendingApprovals ?? 0, to: '/accounting/journals?status=PENDING_APPROVAL', tone: 'text-amber-700' },
                { label: 'Unreconciled Lines', value: data?.counts?.unreconciledTransactions ?? 0, to: '/accounting/reconciliation', tone: 'text-amber-700' },
              ]
            : [
                { label: 'Posted Journals', value: data?.counts?.postedJournals ?? 0, to: '/accounting/journals?status=POSTED', tone: 'text-emerald-700' },
                { label: 'Pending Approvals', value: data?.counts?.pendingApprovals ?? 0, to: '/accounting/journals?status=PENDING_APPROVAL', tone: 'text-amber-700' },
                { label: 'Draft Journals', value: data?.counts?.draftJournals ?? 0, to: '/accounting/journals?status=DRAFT' },
              ];

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{tr(language, 'Accounting Overview')}</h1>
          <p className="text-sm text-slate-500">
            {book?.bookName} · {book?.accountingMethod} · {book?.initialFinancialYearLabel}
          </p>
          {!isAdmin && (
            <p className="mt-1 text-xs font-semibold text-indigo-700">
              {roleLabels[user?.role || ''] || 'User'} view · {roleFocus[user?.role || ''] || 'Role-based financial workspace'}
            </p>
          )}
        </div>

        <div className="w-full flex flex-wrap items-center gap-2 lg:w-auto">
          <select
            value={quickPeriod}
            onChange={(e) => applyQuickPeriod(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="">{tr(language, 'Choose a period')}</option>
            <option value="today">{tr(language, 'Today')}</option>
            <option value="week">{tr(language, 'This week')}</option>
            <option value="month">{tr(language, 'This month')}</option>
            <option value="30d">{tr(language, 'Last 30 days')}</option>
            <option value="quarter">{tr(language, 'This quarter')}</option>
          </select>
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="">{tr(language, 'All Branches')}</option>
            {erpContext?.branches.map((b) => (
              <option key={b._id} value={b._id}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setQuickPeriod('');
              setFromDate(e.target.value);
            }}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => {
              setQuickPeriod('');
              setToDate(e.target.value);
            }}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
          />
          <div className="ml-0 flex w-full items-center gap-2 sm:w-auto sm:ml-auto">
            <button
              type="button"
              onClick={loadOverview}
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              <RefreshCw className="h-4 w-4" />
              {tr(language, 'Refresh')}
            </button>
            {can('ERP_TX_MANAGE') && (
              <Link
                to="/erp/sales"
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
              >
                <Plus className="h-4 w-4" />
                {tr(language, 'New sale')}
              </Link>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {!isAdmin && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {roleCards.map((card) => (
            <Link
              key={card.label}
              to={card.to}
              className="group rounded-xl bg-white border border-slate-200 p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
            >
              <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{card.label}</div>
              <div className={`mt-2 text-2xl font-bold tabular-nums ${card.tone || 'text-slate-900'}`}>
                {card.value}
              </div>
              <div className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-indigo-700">
                Open <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Primary KPI Grid */}
      {widgets.showPrimaryKpis && (isAdmin || user?.role === 'ACCOUNTANT' || user?.role === 'AUDITOR') && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            { label: 'Total Assets', val: kpis?.totalAssetsMinor ?? 0, tone: 'text-slate-900' },
            { label: 'Total Liabilities', val: kpis?.totalLiabilitiesMinor ?? 0, tone: 'text-slate-900' },
            { label: 'Total Equity', val: kpis?.totalEquityMinor ?? 0, tone: 'text-slate-900' },
            { label: 'Total Revenue', val: kpis?.totalRevenueMinor ?? 0, tone: 'text-emerald-700' },
            {
              label: 'Net Profit / Loss',
              val: kpis?.netProfitMinor ?? 0,
              tone: (kpis?.netProfitMinor ?? 0) >= 0 ? 'text-emerald-700' : 'text-rose-700',
            },
          ].map((card) => (
            <div key={card.label} className="rounded-xl bg-white border border-slate-200 p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500 uppercase tracking-wide">{card.label}</div>
              <div className={`mt-2 text-xl font-bold tabular-nums ${card.tone}`}>
                {formatMoney(card.val, cur, prec)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Liquid & Subledger Balances */}
      {widgets.showLiquidBalances && (isAdmin || user?.role === 'ACCOUNTANT' || user?.role === 'AUDITOR') && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            { label: 'Total Expenses', val: kpis?.totalExpensesMinor ?? 0 },
            { label: 'Cash Balance', val: kpis?.cashBalanceMinor ?? 0 },
            { label: 'Bank Balance', val: kpis?.bankBalanceMinor ?? 0 },
            { label: 'Accounts Receivable', val: kpis?.accountsReceivableMinor ?? 0 },
            { label: 'Accounts Payable', val: kpis?.accountsPayableMinor ?? 0 },
          ].map((card) => (
            <div key={card.label} className="rounded-xl bg-white border border-slate-200 p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">{card.label}</div>
              <div className="mt-1.5 text-lg font-semibold tabular-nums text-slate-800">
                {formatMoney(card.val, cur, prec)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Reference-Inspired Visual Analytics Grid */}
      {(isAdmin || user?.role === 'ACCOUNTANT' || user?.role === 'AUDITOR') && (() => {
        const rev = kpis?.totalRevenueMinor ?? 0;
        const exp = kpis?.totalExpensesMinor ?? 0;
        const net = kpis?.netProfitMinor ?? 0;
        const assets = kpis?.totalAssetsMinor ?? 0;
        const liab = kpis?.totalLiabilitiesMinor ?? 0;
        const eq = kpis?.totalEquityMinor ?? 0;
        const cash = kpis?.cashBalanceMinor ?? 0;
        const bank = kpis?.bankBalanceMinor ?? 0;
        const ar = kpis?.accountsReceivableMinor ?? 0;
        const ap = kpis?.accountsPayableMinor ?? 0;

        const netMarginPct = rev > 0 ? Math.max(-100, Math.min(100, (net / rev) * 100)) : 0;
        const gaugeScore =
          rev > 0
            ? Math.max(0, Math.min(100, Math.round(50 + netMarginPct * 0.5)))
            : data?.integrity?.trialBalanceBalanced
              ? 100
              : 40;
        const gaugeLabel = rev > 0 ? `${netMarginPct >= 0 ? '+' : ''}${netMarginPct.toFixed(1)}%` : data?.integrity?.trialBalanceBalanced ? '100%' : '—';
        const gaugeSubtitle =
          rev > 0
            ? net >= 0
              ? 'Net profit margin this period'
              : 'Net loss margin this period'
            : 'Double-entry ledger health';

        const barSeriesMap = {
          Position: [
            { label: 'Assets', value: assets },
            { label: 'Liab.', value: liab },
            { label: 'Equity', value: eq },
            { label: 'Rev.', value: rev },
            { label: 'Exp.', value: exp },
            { label: 'Net', value: net },
          ],
          Liquid: [
            { label: 'Cash', value: cash },
            { label: 'Bank', value: bank },
            { label: 'AR', value: ar },
            { label: 'AP', value: ap },
          ],
          'P&L': [
            { label: 'Revenue', value: rev },
            { label: 'Expenses', value: exp },
            { label: 'Net', value: net },
          ],
          Queues: [
            { label: 'Posted', value: (data?.counts?.postedJournals ?? 0) * Math.pow(10, prec) },
            { label: 'Draft', value: (data?.counts?.draftJournals ?? 0) * Math.pow(10, prec) },
            { label: 'Pending', value: (data?.counts?.pendingApprovals ?? 0) * Math.pow(10, prec) },
            { label: 'Unrec.', value: (data?.counts?.unreconciledTransactions ?? 0) * Math.pow(10, prec) },
          ],
        };

        const insightMap = {
          Position: (
            <>
              Total assets stand at <strong className="text-slate-900">{formatMoney(assets, cur, prec)}</strong> against{' '}
              <strong className="text-slate-900">{formatMoney(liab + eq, cur, prec)}</strong> in liabilities & equity.
            </>
          ),
          Liquid: (
            <>
              Combined Cash & Bank liquidity is <strong className="text-slate-900">{formatMoney(cash + bank, cur, prec)}</strong>.
            </>
          ),
          'P&L': (
            <>
              Net margin is <strong className="text-slate-900">{netMarginPct.toFixed(1)}%</strong> on{' '}
              <strong className="text-slate-900">{formatMoney(rev, cur, prec)}</strong> revenue.
            </>
          ),
          Queues: (
            <>
              You have <strong className="text-slate-900">{data?.counts?.pendingApprovals ?? 0}</strong> pending approvals and{' '}
              <strong className="text-slate-900">{data?.counts?.unreconciledTransactions ?? 0}</strong> unreconciled lines.
            </>
          ),
        };

        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Reference Card 1: Pill Gradient Bar Progress Card */}
            <div className="lg:col-span-5 rounded-3xl bg-white border border-slate-200/90 p-5 sm:p-6 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-xl border border-slate-200 flex items-center justify-center text-slate-700 bg-slate-50">
                      <Activity className="h-4 w-4" />
                    </div>
                    <h2 className="text-sm sm:text-base font-semibold text-slate-900">Your Ledger</h2>
                  </div>
                  <span className="rounded-full bg-slate-100 border border-slate-200/70 px-3 py-1 text-[11px] font-medium text-slate-600">
                    {cur}
                  </span>
                </div>

                <VerticalBarChart
                  currency={cur}
                  precision={progressTab === 'Queues' ? 0 : prec}
                  height={195}
                  allowNegative={progressTab === 'Position' || progressTab === 'P&L'}
                  data={barSeriesMap[progressTab]}
                />

                {/* Segmented Pill Tabs */}
                <div className="mt-5 grid grid-cols-4 gap-1.5">
                  {(['Position', 'Liquid', 'P&L', 'Queues'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setProgressTab(t)}
                      className={`rounded-2xl py-2 text-xs font-semibold transition ${progressTab === t
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/60'
                        }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <ChartInsightBar>{insightMap[progressTab]}</ChartInsightBar>
            </div>

            {/* Reference Card 2: Smooth Wave Area Chart */}
            <div className="lg:col-span-4 rounded-3xl bg-white border border-slate-200/90 p-5 sm:p-6 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-xl border border-slate-200 flex items-center justify-center text-slate-700 bg-slate-50">
                      <Activity className="h-4 w-4" />
                    </div>
                    <h2 className="text-sm sm:text-base font-semibold text-slate-900">Balance Flow</h2>
                  </div>
                  <span className="rounded-full bg-slate-100 border border-slate-200/70 px-3 py-1 text-[11px] font-medium text-slate-600">
                    {book?.accountingMethod}
                  </span>
                </div>

                <SmoothWaveChart
                  currency={cur}
                  precision={prec}
                  height={190}
                  data={[
                    { label: 'Cash', value: Math.max(0, cash) },
                    { label: 'Bank', value: Math.max(0, bank) },
                    { label: 'AR', value: Math.max(0, ar) },
                    { label: 'Rev', value: Math.max(0, rev) },
                    { label: 'Exp', value: Math.max(0, exp) },
                    { label: 'Equity', value: Math.max(0, eq) },
                    { label: 'Assets', value: Math.max(0, assets) },
                  ]}
                />
              </div>

              <ChartInsightBar>
                Click or hover any point on the curve to inspect exact balances.
              </ChartInsightBar>
            </div>

            {/* Reference Card 3: Thick Gradient Arc Gauge */}
            <div className="lg:col-span-3 rounded-3xl bg-white border border-slate-200/90 p-5 sm:p-6 shadow-sm flex flex-col justify-between items-center text-center">
              <div className="w-full text-left">
                <h2 className="text-lg font-semibold leading-snug text-slate-900">
                  {rev > 0 ? (net >= 0 ? 'Profitable' : 'Monitor') : 'Books Are'}
                  <span className="block text-slate-400 font-medium">
                    {rev > 0 ? 'This Period' : 'Balanced'}
                  </span>
                </h2>
              </div>

              <div className="my-2">
                <ArcGaugeChart
                  percent={gaugeScore}
                  valueLabel={gaugeLabel}
                  subtitle={gaugeSubtitle}
                  size={210}
                />
              </div>

              <Link
                to="/accounting/reports"
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white py-3 px-4 text-xs font-semibold shadow-lg shadow-slate-900/15 transition"
              >
                Open Financial Reports
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        );
      })()}

      {/* Secondary Visual Breakdown Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-3xl bg-white border border-slate-200/90 p-5 sm:p-6 shadow-sm flex flex-col justify-between">
          <div className="mb-3">
            <h2 className="text-sm sm:text-base font-semibold text-slate-900 flex items-center gap-2">
              <PieChart className="h-4 w-4 text-indigo-600" />
              Cash & Subledger Composition
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">Distribution across Cash, Bank, AR, and AP</p>
          </div>
          <DonutChart
            currency={cur}
            precision={prec}
            centerLabel="Gross Total"
            data={[
              { label: 'Cash Balance', value: Math.max(0, kpis?.cashBalanceMinor ?? 0) },
              { label: 'Bank Balance', value: Math.max(0, kpis?.bankBalanceMinor ?? 0) },
              { label: 'Receivables (AR)', value: Math.max(0, kpis?.accountsReceivableMinor ?? 0) },
              { label: 'Payables (AP)', value: Math.max(0, kpis?.accountsPayableMinor ?? 0) },
            ]}
          />
        </div>

        <div className="lg:col-span-4 rounded-3xl bg-white border border-slate-200/90 p-5 sm:p-6 shadow-sm space-y-4">
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-slate-900">Key Comparisons</h2>
            <p className="text-xs text-slate-500">Balance ratios side by side</p>
          </div>
          <ComparisonBar
            leftLabel="Total Revenue"
            leftValue={kpis?.totalRevenueMinor ?? 0}
            rightLabel="Total Expenses"
            rightValue={kpis?.totalExpensesMinor ?? 0}
            currency={cur}
            precision={prec}
          />
          <div className="pt-2 border-t border-slate-100">
            <ComparisonBar
              leftLabel="Total Assets"
              leftValue={kpis?.totalAssetsMinor ?? 0}
              rightLabel="Liabilities + Equity"
              rightValue={(kpis?.totalLiabilitiesMinor ?? 0) + (kpis?.totalEquityMinor ?? 0)}
              currency={cur}
              precision={prec}
            />
          </div>
        </div>

        <div className="lg:col-span-3 rounded-3xl bg-white border border-slate-200/90 p-5 sm:p-6 shadow-sm space-y-4">
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-slate-900">Workflow Queues</h2>
            <p className="text-xs text-slate-500">Current operational volume</p>
          </div>
          <HorizontalBarList
            emptyText="No journal activity recorded yet"
            items={[
              { label: 'Posted Journals', value: data?.counts?.postedJournals ?? 0 },
              { label: 'Draft Journals', value: data?.counts?.draftJournals ?? 0 },
              { label: 'Pending Approvals', value: data?.counts?.pendingApprovals ?? 0 },
              { label: 'Unreconciled Lines', value: data?.counts?.unreconciledTransactions ?? 0 },
            ]}
          />
        </div>
      </div>

      {/* Status, Periods & Integrity */}
      {(widgets.showStatusAndQueues || widgets.showIntegrity) &&
        (isAdmin || user?.role === 'ACCOUNTANT' || user?.role === 'JOURNAL_APPROVER' || user?.role === 'AUDITOR') && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {widgets.showStatusAndQueues && (
            <>
              <div className="rounded-xl bg-white border border-slate-200 p-5 shadow-sm space-y-3">
                <h2 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                  <BookCheck className="h-4 w-4 text-indigo-600" />
                  Book & Period Status
                </h2>
                <div className="text-sm space-y-2">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Book Status</span>
                    <StatusBadge status={book?.status || 'ACTIVE'} />
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Cutover Migration</span>
                    <span className="font-medium text-slate-800">
                      {book?.cutoverCompleted ? 'Completed' : 'Pending / Optional'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Current Open Period</span>
                    <span className="font-medium text-slate-800">
                      {data?.periods?.currentPeriod?.name || 'None'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Last Closed Period</span>
                    <span className="font-medium text-slate-800">
                      {data?.periods?.lastClosedPeriod?.name || 'None'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-white border border-slate-200 p-5 shadow-sm space-y-3">
                <h2 className="text-sm font-semibold text-slate-800">Workflow Queues</h2>
                <div className="grid grid-cols-2 gap-3">
                  <Link
                    to="/accounting/journals?status=DRAFT"
                    className="rounded-lg border border-slate-200 p-3 hover:bg-slate-50"
                  >
                    <div className="text-xs text-slate-500">Draft Journals</div>
                    <div className="text-xl font-bold text-slate-900">{data?.counts?.draftJournals ?? 0}</div>
                  </Link>
                  <Link
                    to="/accounting/journals?status=PENDING_APPROVAL"
                    className="rounded-lg border border-slate-200 p-3 hover:bg-slate-50"
                  >
                    <div className="text-xs text-slate-500">Pending Approvals</div>
                    <div className="text-xl font-bold text-amber-700">{data?.counts?.pendingApprovals ?? 0}</div>
                  </Link>
                  <Link
                    to="/accounting/journals?status=POSTED"
                    className="rounded-lg border border-slate-200 p-3 hover:bg-slate-50"
                  >
                    <div className="text-xs text-slate-500">Posted Journals</div>
                    <div className="text-xl font-bold text-emerald-700">{data?.counts?.postedJournals ?? 0}</div>
                  </Link>
                  <Link
                    to="/accounting/reconciliation"
                    className="rounded-lg border border-slate-200 p-3 hover:bg-slate-50"
                  >
                    <div className="text-xs text-slate-500">Unreconciled Lines</div>
                    <div className="text-xl font-bold text-indigo-700">
                      {data?.counts?.unreconciledTransactions ?? 0}
                    </div>
                  </Link>
                </div>
              </div>
            </>
          )}

          {widgets.showIntegrity && (
            <div className="rounded-xl bg-white border border-slate-200 p-5 shadow-sm space-y-3">
              <h2 className="text-sm font-semibold text-slate-800">Accounting Integrity Checks</h2>
              <div className="space-y-2.5 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Trial Balance (Dr = Cr)</span>
                  {data?.integrity?.trialBalanceBalanced ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                      <CheckCircle2 className="h-4 w-4" /> Balanced
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-rose-700 font-medium">
                      <AlertTriangle className="h-4 w-4" /> Out of Balance
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Equation (A = L + E)</span>
                  {data?.integrity?.balanceSheetBalanced ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                      <CheckCircle2 className="h-4 w-4" /> Verified
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-rose-700 font-medium">
                      <AlertTriangle className="h-4 w-4" /> Variance
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Unbalanced Posted Entries</span>
                  <span className="font-mono font-semibold text-slate-800">
                    {data?.integrity?.unbalancedPostedCount ?? 0}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Recent Journal Activity */}
      {widgets.showRecentJournals &&
        (isAdmin || user?.role === 'ACCOUNTANT' || user?.role === 'JOURNAL_APPROVER' || user?.role === 'AUDITOR') && (
        <div className="rounded-xl bg-white border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-800">Recent Journal Activity</h2>
            <Link to="/accounting/journals" className="text-xs font-medium text-indigo-600 hover:underline">
              View Full Register →
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-left">Journal #</th>
                  <th className="px-4 py-3 text-left">Date</th>
                  <th className="px-4 py-3 text-left">Source</th>
                  <th className="px-4 py-3 text-left">Description</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-left">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.recentJournals || []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      No journals recorded yet. Create a manual journal or post an ERP transaction.
                    </td>
                  </tr>
                ) : (
                  data?.recentJournals?.map((j) => (
                    <tr key={j._id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-medium text-indigo-700">{j.journalNumber}</td>
                      <td className="px-4 py-3 text-slate-600">{formatDate(j.journalDate)}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{j.sourceModule}</td>
                      <td className="px-4 py-3 text-slate-800">{j.description}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {formatMoney(j.totalDebitMinor, cur, prec)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={j.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

