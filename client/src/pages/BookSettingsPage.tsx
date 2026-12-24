import React, { useEffect, useState } from 'react';
import { Lock, Save } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, extractErrorMessage } from '../services/api';
import { AccountItem } from '../types';
import { CURRENCIES, PAYMENT_CURRENCIES } from '../data/currencies';

const MAPPING_FIELDS = [
  ['cashAccountId', 'Cash Account'],
  ['bankAccountId', 'Bank Account'],
  ['salesRevenueAccountId', 'Sales Revenue'],
  ['salesReturnAccountId', 'Sales Returns (Contra)'],
  ['accountsReceivableAccountId', 'Accounts Receivable'],
  ['accountsPayableAccountId', 'Accounts Payable'],
  ['inventoryAccountId', 'Inventory Asset'],
  ['cogsAccountId', 'Cost of Goods Sold'],
  ['expenseAccountId', 'Default Expense Account'],
  ['taxPayableAccountId', 'Output Tax Payable'],
  ['taxReceivableAccountId', 'Recoverable Input Tax'],
  ['retainedEarningsAccountId', 'Retained Earnings'],
  ['openingBalanceClearingAccountId', 'Opening Balance Clearing'],
  ['roundingAdjustmentAccountId', 'Rounding Adjustment'],
  ['depreciationExpenseAccountId', 'Depreciation Expense'],
  ['accumulatedDepreciationAccountId', 'Accumulated Depreciation'],
];

export const BookSettingsPage: React.FC = () => {
  const { can } = useAuth();
  const [book, setBook] = useState<any>(null);
  const [locked, setLocked] = useState(false);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [error, setError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');

  const load = async () => {
    setError('');
    try {
      const [settingsRes, accRes] = await Promise.all([
        api.get('/accounting/books/settings'),
        api.get('/accounting/accounts', { params: { isPosting: 'true', isActive: 'true' } }),
      ]);
      const loadedBook = settingsRes.data.data.book;
      setBook({
        ...loadedBook,
        previousBaseCurrency: loadedBook.previousBaseCurrency || loadedBook.baseCurrency,
      });
      setLocked(settingsRes.data.data.criticalSettingsLocked);
      setAuditLogs(settingsRes.data.data.auditLogs);
      setAccounts(accRes.data.data.flat);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!book) return;
    setError('');
    setSavedMsg('');
    setSaveState('saving');
    try {
      await api.put('/accounting/books/settings', {
        bookName: book.bookName,
        baseCurrency: book.baseCurrency,
        currencyPrecision: book.currencyPrecision,
        baseCurrencyExchangeRate: book.baseCurrencyExchangeRate,
        accountingMethod: book.accountingMethod,
        dateFormat: book.dateFormat,
        roundingMode: book.roundingMode,
        defaultMappings: book.defaultMappings,
        postingSettings: book.postingSettings,
      });
      setSavedMsg('Book settings saved and audited.');
      setSaveState('saved');
      await load();
    } catch (err) {
      setSaveState('idle');
      setError(extractErrorMessage(err));
    }
  };

  if (!book) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-slate-900">Book Settings</h1>
        {error && (
          <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Accounting Book Settings</h1>
          <p className="text-sm text-slate-500">
            Configure general ledger rules, default account mappings, and posting controls
          </p>
        </div>
        {locked && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
            <Lock className="h-3.5 w-3.5" /> Critical settings locked after posted journals
          </span>
        )}
      </div>

      {error && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {savedMsg && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-700">
          {savedMsg}
        </div>
      )}

      <form
        onSubmit={handleSave}
        onChange={() => {
          if (saveState === 'saved') setSaveState('idle');
        }}
        className="space-y-6"
      >
        <div className="rounded-xl bg-white border border-slate-200 p-6 space-y-4">
          <h2 className="text-sm font-bold uppercase text-slate-600">General Settings</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Book Name</label>
              <input
                value={book.bookName}
                onChange={(e) => setBook({ ...book, bookName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Payment / Base Currency</label>
              <div className="mb-2 grid grid-cols-2 gap-2">
                {PAYMENT_CURRENCIES.map((currency) => (
                  <button
                    key={currency.code}
                    type="button"
                    onClick={() =>
                      (setSaveState('idle'),
                      setBook({
                        ...book,
                        baseCurrency: currency.code,
                        currencyPrecision: currency.precision,
                        baseCurrencyExchangeRate:
                          book.previousBaseCurrency === 'INR' && currency.code === 'SAR'
                            ? (book.baseCurrencyExchangeRate || 0.0435)
                            : book.baseCurrencyExchangeRate,
                      }))
                    }
                    className={`inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition ${
                      book.baseCurrency === currency.code
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                        : 'border-slate-300 bg-white text-slate-700 hover:border-indigo-300'
                    }`}
                  >
                    <span className="text-base">{currency.symbol}</span>
                    {currency.code}
                  </button>
                ))}
              </div>
              <select
                value={book.baseCurrency}
                onChange={(e) => {
                  const currency = CURRENCIES.find((item) => item.code === e.target.value);
                  setSaveState('idle');
                  setBook({
                    ...book,
                    baseCurrency: e.target.value,
                    currencyPrecision: currency?.precision ?? book.currencyPrecision,
                    baseCurrencyExchangeRate:
                      book.previousBaseCurrency === 'INR' && e.target.value === 'SAR'
                        ? (book.baseCurrencyExchangeRate || 0.0435)
                        : book.baseCurrencyExchangeRate,
                  });
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              >
                {CURRENCIES.map((currency) => (
                  <option key={currency.code} value={currency.code}>
                    {currency.code} - {currency.name} ({currency.symbol})
                  </option>
                ))}
              </select>
              {book.baseCurrency !== book.previousBaseCurrency &&
                book.previousBaseCurrency === 'INR' &&
                book.baseCurrency === 'SAR' && (
                  <div className="mt-2">
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Conversion rate (1 INR = SAR)
                    </label>
                    <input
                      type="number"
                      min="0.000001"
                      step="0.000001"
                      value={book.baseCurrencyExchangeRate || 0.0435}
                      onChange={(e) =>
                        (setSaveState('idle'),
                        setBook({
                          ...book,
                          baseCurrencyExchangeRate: Number(e.target.value),
                          previousBaseCurrency: book.previousBaseCurrency,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Accounting Method
              </label>
              <select
                disabled={locked}
                value={book.accountingMethod}
                onChange={(e) => setBook({ ...book, accountingMethod: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              >
                <option value="ACCRUAL">Accrual</option>
                <option value="CASH">Cash</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Journal Number Prefix
              </label>
              <input
                value={book.postingSettings.journalNumberPrefix}
                onChange={(e) =>
                  setBook({
                    ...book,
                    postingSettings: {
                      ...book.postingSettings,
                      journalNumberPrefix: e.target.value.toUpperCase(),
                    },
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Rounding Mode</label>
              <select
                value={book.roundingMode}
                onChange={(e) => setBook({ ...book, roundingMode: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="HALF_UP">Half Up</option>
                <option value="HALF_EVEN">Half Even</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 text-sm">
            {[
              ['autoPostSystemJournals', 'Automatically post ERP system-generated journals'],
              ['requireManualJournalApproval', 'Require approval before posting manual journals'],
              ['allowBackdatedPosting', 'Allow backdated postings within open periods'],
              ['restrictClosedPeriodPosting', 'Strictly block postings to closed/locked periods'],
            ].map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={Boolean(book.postingSettings[key])}
                  onChange={(e) =>
                    setBook({
                      ...book,
                      postingSettings: { ...book.postingSettings, [key]: e.target.checked },
                    })
                  }
                />
                {label}
              </label>
            ))}
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-6 space-y-4">
          <h2 className="text-sm font-bold uppercase text-slate-600">Default Account Mappings</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {MAPPING_FIELDS.map(([key, label]) => (
              <div key={key}>
                <label className="block text-xs font-semibold text-slate-600 mb-1">{label}</label>
                <select
                  value={book.defaultMappings?.[key] || ''}
                  onChange={(e) =>
                    setBook({
                      ...book,
                      defaultMappings: { ...book.defaultMappings, [key]: e.target.value },
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Select account...</option>
                  {accounts.map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>

        {can('BOOK_SETTINGS_EDIT') && (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saveState === 'saving'}
              className="inline-flex min-w-44 justify-center items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-wait disabled:opacity-80 hover:bg-indigo-700"
            >
              <Save className="h-4 w-4" />
              {saveState === 'saving'
                ? 'Saving...'
                : saveState === 'saved'
                  ? 'Saved'
                  : 'Save Book Settings'}
            </button>
          </div>
        )}
      </form>

      <div className="rounded-xl bg-white border border-slate-200 p-6 space-y-3">
        <h2 className="text-sm font-bold uppercase text-slate-600">Configuration Audit Trail</h2>
        <div className="space-y-2 text-xs">
          {auditLogs.map((log) => (
            <div key={log._id} className="flex justify-between bg-slate-50 px-3 py-2 rounded">
              <span>
                <strong>{log.action}</strong> by {log.actorName} ({log.actorRole})
              </span>
              <span className="text-slate-500">{new Date(log.timestamp).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

