import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, extractErrorMessage } from '../services/api';
import { AccountItem } from '../types';
import { formatMoney, parseDecimalToMinor } from '../utils/money';

interface LineDraft {
  accountId: string;
  narration: string;
  debit: string;
  credit: string;
  costCenter: string;
}

const MANUAL_TYPES = [
  { value: 'GENERAL_ADJUSTMENT', label: 'General Adjustment' },
  { value: 'DEPRECIATION', label: 'Depreciation' },
  { value: 'ACCRUED_EXPENSE', label: 'Accrued Expense' },
  { value: 'OUTSTANDING_EXPENSE', label: 'Outstanding Expense' },
  { value: 'PREPAID_EXPENSE', label: 'Prepaid Expense' },
  { value: 'PROVISION', label: 'Provision' },
  { value: 'ACCOUNT_TRANSFER', label: 'Account Transfer' },
  { value: 'CORRECTION', label: 'Correction Entry' },
  { value: 'OPENING_BALANCE_ADJUSTMENT', label: 'Opening Balance Adjustment' },
  { value: 'RECLASSIFICATION', label: 'Reclassification Entry' },
];

export const ManualJournalsPage: React.FC = () => {
  const { erpContext, can } = useAuth();
  const navigate = useNavigate();

  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [branchId, setBranchId] = useState('');
  const [journalDate, setJournalDate] = useState(new Date().toISOString().slice(0, 10));
  const [manualJournalType, setManualJournalType] = useState('GENERAL_ADJUSTMENT');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [description, setDescription] = useState('');
  const [lines, setLines] = useState<LineDraft[]>([
    { accountId: '', narration: '', debit: '', credit: '', costCenter: '' },
    { accountId: '', narration: '', debit: '', credit: '', costCenter: '' },
  ]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const cur = erpContext?.company?.baseCurrency || 'USD';

  useEffect(() => {
    if (erpContext?.branches?.length && !branchId) {
      setBranchId(erpContext.branches[0]._id);
    }
  }, [erpContext, branchId]);

  useEffect(() => {
    api
      .get('/accounting/accounts', { params: { isPosting: 'true', isActive: 'true' } })
      .then((res) => setAccounts(res.data.data.flat))
      .catch((err) => setError(extractErrorMessage(err)));
  }, []);

  const updateLine = (index: number, patch: Partial<LineDraft>) => {
    setLines((prev) => prev.map((l, i) => (i === index ? { ...l, ...patch } : l)));
  };

  const addLine = () => {
    setLines((prev) => [
      ...prev,
      { accountId: '', narration: '', debit: '', credit: '', costCenter: '' },
    ]);
  };

  const removeLine = (index: number) => {
    if (lines.length <= 2) return;
    setLines((prev) => prev.filter((_, i) => i !== index));
  };

  const computeTotals = () => {
    let debitMinor = 0;
    let creditMinor = 0;
    try {
      for (const l of lines) {
        debitMinor += l.debit ? parseDecimalToMinor(l.debit, 2) : 0;
        creditMinor += l.credit ? parseDecimalToMinor(l.credit, 2) : 0;
      }
      return { debitMinor, creditMinor, parseError: '' };
    } catch (err) {
      return {
        debitMinor,
        creditMinor,
        parseError: err instanceof Error ? err.message : 'Invalid amount',
      };
    }
  };

  const { debitMinor, creditMinor, parseError } = computeTotals();
  const isBalanced = debitMinor === creditMinor && debitMinor > 0 && !parseError;

  const submitJournal = async (action: 'DRAFT' | 'SUBMIT' | 'POST') => {
    setError('');
    if (parseError) {
      setError(parseError);
      return;
    }
    setSubmitting(true);
    try {
      const payloadLines = lines.map((l) => ({
        accountId: l.accountId,
        narration: l.narration || undefined,
        debitMinor: l.debit ? parseDecimalToMinor(l.debit, 2) : 0,
        creditMinor: l.credit ? parseDecimalToMinor(l.credit, 2) : 0,
        costCenter: l.costCenter || undefined,
      }));
      await api.post('/accounting/journals', {
        branchId,
        journalDate,
        manualJournalType,
        referenceNumber: referenceNumber || undefined,
        description,
        lines: payloadLines,
        action,
      });
      navigate('/accounting/journals');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Manual Journal Entry</h1>
        <p className="text-sm text-slate-500">
          Create balanced adjusting, accrual, depreciation, or reclassification journals
        </p>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="rounded-xl bg-white border border-slate-200 shadow-sm p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Journal Date</label>
            <input
              type="date"
              value={journalDate}
              onChange={(e) => setJournalDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Branch</label>
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {erpContext?.branches.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Entry Type</label>
            <select
              value={manualJournalType}
              onChange={(e) => setManualJournalType(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {MANUAL_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Reference #</label>
            <input
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="Optional ref"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Journal Description
          </label>
          <input
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. Monthly office rent accrual for December"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5 text-left">Account (Active Posting Only)</th>
                <th className="px-3 py-2.5 text-left">Line Narration</th>
                <th className="px-3 py-2.5 text-left w-28">Cost Center</th>
                <th className="px-3 py-2.5 text-right w-32">Debit</th>
                <th className="px-3 py-2.5 text-right w-32">Credit</th>
                <th className="px-3 py-2.5 w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lines.map((line, idx) => (
                <tr key={idx}>
                  <td className="px-3 py-2">
                    <select
                      value={line.accountId}
                      onChange={(e) => updateLine(idx, { accountId: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                    >
                      <option value="">Select posting account...</option>
                      {accounts.map((a) => (
                        <option key={a._id} value={a._id}>
                          {a.code} — {a.name} ({a.classification})
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    <input
                      value={line.narration}
                      onChange={(e) => updateLine(idx, { narration: e.target.value })}
                      placeholder="Line narration"
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      value={line.costCenter}
                      onChange={(e) => updateLine(idx, { costCenter: e.target.value })}
                      placeholder="CC-01"
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      value={line.debit}
                      onChange={(e) =>
                        updateLine(idx, {
                          debit: e.target.value,
                          credit: e.target.value ? '' : line.credit,
                        })
                      }
                      placeholder="0.00"
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-right font-mono"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      value={line.credit}
                      onChange={(e) =>
                        updateLine(idx, {
                          credit: e.target.value,
                          debit: e.target.value ? '' : line.debit,
                        })
                      }
                      placeholder="0.00"
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-right font-mono"
                    />
                  </td>
                  <td className="px-3 py-2 text-center">
                    <button
                      type="button"
                      disabled={lines.length <= 2}
                      onClick={() => removeLine(idx)}
                      className="text-slate-400 hover:text-rose-600 disabled:opacity-30"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-50 font-semibold">
              <tr>
                <td colSpan={3} className="px-3 py-3">
                  <button
                    type="button"
                    onClick={addLine}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Journal Line
                  </button>
                </td>
                <td className="px-3 py-3 text-right font-mono">{formatMoney(debitMinor, cur)}</td>
                <td className="px-3 py-3 text-right font-mono">{formatMoney(creditMinor, cur)}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <div className="text-sm">
            {isBalanced ? (
              <span className="text-emerald-700 font-medium">
                Balanced ({formatMoney(debitMinor, cur)})
              </span>
            ) : (
              <span className="text-rose-700 font-medium">
                Out of balance by {formatMoney(Math.abs(debitMinor - creditMinor), cur)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {can('JOURNAL_CREATE') && (
              <button
                type="button"
                disabled={submitting || !isBalanced}
                onClick={() => submitJournal('DRAFT')}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Save Draft
              </button>
            )}
            {can('JOURNAL_SUBMIT') && (
              <button
                type="button"
                disabled={submitting || !isBalanced}
                onClick={() => submitJournal('SUBMIT')}
                className="px-4 py-2 rounded-lg bg-amber-600 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                Submit for Approval
              </button>
            )}
            {can('JOURNAL_POST') && (
              <button
                type="button"
                disabled={submitting || !isBalanced}
                onClick={() => submitJournal('POST')}
                className="px-4 py-2 rounded-lg bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                Post Immediately
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

