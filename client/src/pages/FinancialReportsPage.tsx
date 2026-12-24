import React, { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, extractErrorMessage } from '../services/api';
import { formatDate, formatMoney } from '../utils/money';

type ReportTab =
  | 'trial-balance'
  | 'profit-and-loss'
  | 'balance-sheet'
  | 'cash-flow'
  | 'general-ledger'
  | 'ar-aging'
  | 'ap-aging'
  | 'day-book';

export const FinancialReportsPage: React.FC = () => {
  const { erpContext } = useAuth();
  const companyName = erpContext?.company?.name || 'LedgerCore ERP';
  const [tab, setTab] = useState<ReportTab>('trial-balance');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [branchId, setBranchId] = useState('');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const cur = erpContext?.company?.baseCurrency || 'USD';

  const loadReport = async () => {
    setLoading(true);
    setError('');
    try {
      const params: Record<string, string> = {};
      if (fromDate) params.fromDate = fromDate;
      if (toDate) params.toDate = toDate;
      if (branchId) params.branchId = branchId;

      let url = `/accounting/reports/${tab}`;
      if (tab === 'ar-aging') {
        url = '/accounting/reports/aging';
        params.type = 'AR';
      } else if (tab === 'ap-aging') {
        url = '/accounting/reports/aging';
        params.type = 'AP';
      } else if (tab === 'day-book') {
        url = '/accounting/reports/books';
        params.mode = 'DAY_BOOK';
      }
      const res = await api.get(url, { params });
      setData(res.data.data);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
  }, [tab, branchId]);

  const reportTitles: Record<ReportTab, string> = {
    'trial-balance': 'Trial Balance',
    'profit-and-loss': 'Statement of Profit and Loss',
    'balance-sheet': 'Statement of Financial Position',
    'cash-flow': 'Statement of Cash Flows',
    'general-ledger': 'General Ledger',
    'ar-aging': 'Accounts Receivable Aging',
    'ap-aging': 'Accounts Payable Aging',
    'day-book': 'Day Book',
  };
  const periodLabel = fromDate || toDate
    ? `${fromDate ? formatDate(fromDate) : 'Beginning'} — ${toDate ? formatDate(toDate) : 'Present'}`
    : 'For the period ending present';

  const exportFile = async (format: 'xlsx' | 'pdf' | 'csv') => {
    const exportType = ['trial-balance', 'profit-and-loss', 'balance-sheet', 'cash-flow'].includes(tab)
      ? tab
      : 'trial-balance';
    const res = await api.get('/accounting/reports/export', {
      params: { type: exportType, format, fromDate, toDate, branchId },
      responseType: 'blob',
    });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${exportType}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Financial Reports</h1>
          <p className="text-sm text-slate-500">
            Generated directly from posted general ledger journal entries and subledgers
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportFile('xlsx')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> Excel
          </button>
          <button
            type="button"
            onClick={() => exportFile('pdf')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> PDF
          </button>
          <button
            type="button"
            onClick={() => exportFile('csv')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            <Printer className="h-3.5 w-3.5" /> Print
          </button>
        </div>
      </div>

      {/* Tabs & Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4 no-print">
        <div className="flex flex-wrap gap-1.5">
          {[
            ['trial-balance', 'Trial Balance'],
            ['profit-and-loss', 'Profit & Loss'],
            ['balance-sheet', 'Balance Sheet'],
            ['cash-flow', 'Cash Flow'],
            ['general-ledger', 'General Ledger'],
            ['day-book', 'Day Book'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id as ReportTab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                tab === id
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          >
            <option value="">All Branches</option>
            {erpContext?.branches.map((b) => (
              <option key={b._id} value={b._id}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
          />
          <button
            type="button"
            onClick={loadReport}
            className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Run Report
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="p-8 text-sm text-slate-500">Generating report...</div>
      ) : !data ? null : (
        <div className="account-report rounded-xl bg-white border border-slate-200 shadow-sm p-4 sm:p-8">
          <div className="report-letterhead mb-6 border-b-2 border-slate-900 pb-4 text-center">
            <div className="text-lg font-bold uppercase tracking-wide text-slate-950">{companyName}</div>
            <div className="mt-1 text-xl font-bold text-slate-950">{reportTitles[tab]}</div>
            <div className="mt-1 text-xs text-slate-600">
              {periodLabel} · {cur}
            </div>
          </div>
          {tab === 'trial-balance' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <h2 className="text-lg font-bold text-slate-900">Trial Balance</h2>
                <span
                  className={`text-xs font-semibold px-2.5 py-1 rounded ${
                    data.isBalanced ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  {data.isBalanced ? 'BALANCED' : 'OUT OF BALANCE'}
                </span>
              </div>
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2 text-left">Code</th>
                    <th className="px-3 py-2 text-left">Account</th>
                    <th className="px-3 py-2 text-right">Period Dr</th>
                    <th className="px-3 py-2 text-right">Period Cr</th>
                    <th className="px-3 py-2 text-right">Closing Dr</th>
                    <th className="px-3 py-2 text-right">Closing Cr</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.rows?.map((r: any) => (
                    <tr key={r.accountId}>
                      <td className="px-3 py-2 font-mono">{r.code}</td>
                      <td className="px-3 py-2">{r.name}</td>
                      <td className="px-3 py-2 text-right font-mono">
                        {formatMoney(r.periodDebitMinor, cur)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono">
                        {formatMoney(r.periodCreditMinor, cur)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-medium">
                        {formatMoney(r.closingDebitMinor, cur)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-medium">
                        {formatMoney(r.closingCreditMinor, cur)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-50 font-bold">
                  <tr>
                    <td colSpan={2} className="px-3 py-2.5">
                      TOTAL
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono">
                      {formatMoney(data.totals?.periodDebitMinor || 0, cur)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono">
                      {formatMoney(data.totals?.periodCreditMinor || 0, cur)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono">
                      {formatMoney(data.totals?.closingDebitMinor || 0, cur)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono">
                      {formatMoney(data.totals?.closingCreditMinor || 0, cur)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {tab === 'profit-and-loss' && data.current && (
            <div className="space-y-6">
              <h2 className="text-lg font-bold text-slate-900">Profit & Loss Statement</h2>
              <div className="space-y-5 max-w-3xl">
              {[
                ['Revenue', data.current.sections.revenue],
                ['Other Income', data.current.sections.otherIncome],
                ['Cost of Goods Sold', data.current.sections.cogs],
                ['Operating Expenses', data.current.sections.operatingExpenses],
                ['Administrative Expenses', data.current.sections.adminExpenses],
                ['Finance Expenses', data.current.sections.financeExpenses],
              ].map(([title, items]: any) => (
                <div key={title} className="space-y-1">
                  <div className="text-xs font-bold uppercase tracking-wide text-slate-500 border-b pb-1">
                    {title}
                  </div>
                  {items.length === 0 ? (
                    <div className="text-xs text-slate-400 py-1">No entries</div>
                  ) : (
                    items.map((x: any) => (
                      <div key={x.accountId} className="flex justify-between text-sm py-0.5">
                        <span>
                          <span className="font-mono text-xs text-slate-500 mr-2">{x.code}</span>
                          {x.name}
                        </span>
                        <span className="font-mono">{formatMoney(x.amountMinor, cur)}</span>
                      </div>
                    ))
                  )}
                </div>
              ))}
              <div className="border-t-2 border-slate-900 pt-3 space-y-1.5 text-sm">
                <div className="flex justify-between font-semibold">
                  <span>Gross Profit</span>
                  <span className="font-mono">{formatMoney(data.current.grossProfitMinor, cur)}</span>
                </div>
                <div className="flex justify-between text-base font-bold">
                  <span>Net Profit / (Loss)</span>
                  <span className="font-mono">{formatMoney(data.current.netProfitMinor, cur)}</span>
                </div>
              </div>
              </div>
            </div>
          )}

          {tab === 'balance-sheet' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900">Balance Sheet</h2>
                <span
                  className={`text-xs font-semibold px-2.5 py-1 rounded ${
                    data.equationBalanced
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  {data.equationBalanced ? 'A = L + E VERIFIED' : 'EQUATION MISMATCH'}
                </span>
              </div>
              <div className="space-y-5 max-w-3xl">
              {[
                ['Current Assets', data.sections?.currentAssets],
                ['Non-Current Assets', data.sections?.nonCurrentAssets],
                ['Current Liabilities', data.sections?.currentLiabilities],
                ['Non-Current Liabilities', data.sections?.nonCurrentLiabilities],
                ['Equity', data.sections?.equity],
              ].map(([title, items]: any) => (
                <div key={title} className="space-y-1">
                  <div className="text-xs font-bold uppercase tracking-wide text-slate-500 border-b pb-1">
                    {title}
                  </div>
                  {(items || []).map((x: any) => (
                    <div key={x.accountId} className="flex justify-between text-sm py-0.5">
                      <span>
                        <span className="font-mono text-xs text-slate-500 mr-2">{x.code}</span>
                        {x.name}
                      </span>
                      <span className="font-mono">{formatMoney(x.amountMinor, cur)}</span>
                    </div>
                  ))}
                </div>
              ))}
              <div className="flex justify-between text-sm py-1 border-t">
                <span>Current-Period Net Earnings</span>
                <span className="font-mono">
                  {formatMoney(data.currentPeriodEarningsMinor || 0, cur)}
                </span>
              </div>
              <div className="border-t-2 border-slate-900 pt-3 space-y-1 text-sm font-bold">
                <div className="flex justify-between">
                  <span>TOTAL ASSETS</span>
                  <span className="font-mono">{formatMoney(data.totalAssetsMinor || 0, cur)}</span>
                </div>
                <div className="flex justify-between">
                  <span>TOTAL LIABILITIES + EQUITY</span>
                  <span className="font-mono">
                    {formatMoney(
                      (data.totalLiabilitiesMinor || 0) + (data.totalEquityWithEarningsMinor || 0),
                      cur
                    )}
                  </span>
                </div>
              </div>
              </div>
            </div>
          )}

          {tab === 'cash-flow' && (
            <div className="space-y-6">
              <div className="flex justify-between items-center">
                <h2 className="text-lg font-bold text-slate-900">Cash Flow Statement</h2>
                <span className="text-xs font-semibold px-2.5 py-1 rounded bg-emerald-50 text-emerald-700">
                  {data.reconciles ? 'CASH RECONCILED' : 'CHECK VARIANCE'}
                </span>
              </div>
              <div className="space-y-5 max-w-3xl">
              {[
                ['Operating Activities', data.activities?.operating, data.operatingTotalMinor],
                ['Investing Activities', data.activities?.investing, data.investingTotalMinor],
                ['Financing Activities', data.activities?.financing, data.financingTotalMinor],
              ].map(([title, list, total]: any) => (
                <div key={title} className="space-y-1">
                  <div className="text-xs font-bold uppercase text-slate-500 border-b pb-1 flex justify-between">
                    <span>{title}</span>
                    <span className="font-mono">{formatMoney(total || 0, cur)}</span>
                  </div>
                  {(list || []).map((item: any, idx: number) => (
                    <div key={idx} className="flex justify-between text-sm py-0.5">
                      <span>{item.label}</span>
                      <span className="font-mono">{formatMoney(item.amountMinor, cur)}</span>
                    </div>
                  ))}
                </div>
              ))}
              <div className="border-t-2 border-slate-900 pt-3 space-y-1 text-sm font-bold">
                <div className="flex justify-between">
                  <span>Opening Cash</span>
                  <span className="font-mono">{formatMoney(data.openingCashMinor || 0, cur)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Net Cash Movement</span>
                  <span className="font-mono">{formatMoney(data.netCashMovementMinor || 0, cur)}</span>
                </div>
                <div className="flex justify-between text-base">
                  <span>Closing Cash</span>
                  <span className="font-mono">{formatMoney(data.closingCashMinor || 0, cur)}</span>
                </div>
              </div>
              </div>
            </div>
          )}

          {tab === 'general-ledger' && (
            <div className="space-y-6">
              <h2 className="text-lg font-bold text-slate-900">General Ledger</h2>
              {(data.ledgers || []).map((l: any) => (
                <div key={l.accountId} className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="bg-slate-50 px-4 py-2.5 flex justify-between text-sm font-semibold">
                    <span>
                      {l.code} — {l.name}
                    </span>
                    <span className="font-mono">
                      Opening: {formatMoney(l.openingBalanceMinor, cur)} · Closing:{' '}
                      {formatMoney(l.closingBalanceMinor, cur)}
                    </span>
                  </div>
                  <table className="w-full text-xs">
                    <thead className="border-b bg-white text-slate-500">
                      <tr>
                        <th className="px-3 py-2 text-left">Date</th>
                        <th className="px-3 py-2 text-left">Journal #</th>
                        <th className="px-3 py-2 text-left">Narration</th>
                        <th className="px-3 py-2 text-right">Debit</th>
                        <th className="px-3 py-2 text-right">Credit</th>
                        <th className="px-3 py-2 text-right">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {l.entries.map((e: any, i: number) => (
                        <tr key={i}>
                          <td className="px-3 py-1.5">{formatDate(e.journalDate)}</td>
                          <td className="px-3 py-1.5 font-mono">{e.journalNumber}</td>
                          <td className="px-3 py-1.5">{e.narration}</td>
                          <td className="px-3 py-1.5 text-right font-mono">
                            {e.debitMinor ? formatMoney(e.debitMinor, cur) : '—'}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono">
                            {e.creditMinor ? formatMoney(e.creditMinor, cur) : '—'}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono font-semibold">
                            {formatMoney(e.runningBalanceMinor, cur)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          )}

          {(tab === 'ar-aging' || tab === 'ap-aging') && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900">
                {tab === 'ar-aging' ? 'Accounts Receivable Aging' : 'Accounts Payable Aging'}
              </h2>
              <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
                {[
                  ['Current', data.buckets?.current],
                  ['1–30 Days', data.buckets?.days1to30],
                  ['31–60 Days', data.buckets?.days31to60],
                  ['61–90 Days', data.buckets?.days61to90],
                  ['90+ Days', data.buckets?.days90plus],
                  ['Total', data.buckets?.totalOutstandingMinor],
                ].map(([lbl, val]: any) => (
                  <div key={lbl} className="rounded-lg border p-3 bg-slate-50">
                    <div className="text-xs text-slate-500">{lbl}</div>
                    <div className="font-mono font-bold text-sm mt-1">
                      {formatMoney(val || 0, cur)}
                    </div>
                  </div>
                ))}
              </div>
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2 text-left">Document #</th>
                    <th className="px-3 py-2 text-left">Party</th>
                    <th className="px-3 py-2 text-left">Due Date</th>
                    <th className="px-3 py-2 text-left">Bucket</th>
                    <th className="px-3 py-2 text-right">Outstanding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data.rows || []).map((r: any) => (
                    <tr key={r.documentId}>
                      <td className="px-3 py-2 font-mono">{r.documentNumber}</td>
                      <td className="px-3 py-2">{r.partyName}</td>
                      <td className="px-3 py-2">{formatDate(r.dueDate)}</td>
                      <td className="px-3 py-2">{r.bucket}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold">
                        {formatMoney(r.outstandingMinor, cur)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'day-book' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900">Day Book (Posted Journals)</h2>
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2 text-left">Date</th>
                    <th className="px-3 py-2 text-left">Journal #</th>
                    <th className="px-3 py-2 text-left">Source</th>
                    <th className="px-3 py-2 text-left">Description</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data.entries || []).map((e: any) => (
                    <tr key={e._id}>
                      <td className="px-3 py-2">{formatDate(e.journalDate)}</td>
                      <td className="px-3 py-2 font-mono">{e.journalNumber}</td>
                      <td className="px-3 py-2 text-xs">{e.sourceModule}</td>
                      <td className="px-3 py-2">{e.description}</td>
                      <td className="px-3 py-2 text-right font-mono">
                        {formatMoney(e.totalDebitMinor, cur)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

