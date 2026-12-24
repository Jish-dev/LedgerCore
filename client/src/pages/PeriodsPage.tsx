import React, { useEffect, useState } from 'react';
import { CalendarPlus, CheckCircle2, Lock, RotateCcw, ShieldAlert } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { api, extractErrorMessage } from '../services/api';
import { AccountingPeriodItem, FinancialYearItem } from '../types';
import { formatDate } from '../utils/money';

export const PeriodsPage: React.FC = () => {
  const { can } = useAuth();
  const [financialYears, setFinancialYears] = useState<FinancialYearItem[]>([]);
  const [periods, setPeriods] = useState<AccountingPeriodItem[]>([]);
  const [newStartYear, setNewStartYear] = useState(new Date().getUTCFullYear() + 1);
  const [error, setError] = useState('');
  const [checklist, setChecklist] = useState<{
    periodId: string;
    periodName: string;
    canClose: boolean;
    blockingErrors: Array<{ code: string; message: string; count: number }>;
    warnings: Array<{ code: string; message: string; count: number }>;
  } | null>(null);

  const load = async () => {
    setError('');
    try {
      const res = await api.get('/accounting/periods');
      setFinancialYears(res.data.data.financialYears);
      setPeriods(res.data.data.periods);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const generateFy = async () => {
    setError('');
    try {
      await api.post('/accounting/financial-years', { startYear: Number(newStartYear) });
      await load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const runAction = async (periodId: string, action: 'open' | 'close' | 'lock') => {
    setError('');
    try {
      await api.post(`/accounting/periods/${periodId}/${action}`);
      setChecklist(null);
      await load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const checkBeforeClose = async (periodId: string) => {
    setError('');
    try {
      const res = await api.get(`/accounting/periods/${periodId}/close-checks`);
      setChecklist(res.data.data);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleReopen = async (periodId: string) => {
    const reason = window.prompt('Enter mandatory reason for reopening closed period:');
    if (!reason) return;
    setError('');
    try {
      await api.post(`/accounting/periods/${periodId}/reopen`, { reason });
      await load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleYearEndClose = async (fyId: string) => {
    if (!window.confirm('Close financial year and transfer net profit/loss to Retained Earnings?')) {
      return;
    }
    setError('');
    try {
      await api.post(`/accounting/financial-years/${fyId}/close`);
      await load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Accounting Periods & Financial Years</h1>
          <p className="text-sm text-slate-500">
            Control open posting windows, pre-close integrity checks, locks, and year-end closing
          </p>
        </div>

        {can('PERIOD_MANAGE') && (
          <div className="flex items-center gap-2">
            <input
              type="number"
              value={newStartYear}
              onChange={(e) => setNewStartYear(Number(e.target.value))}
              className="w-24 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <button
              type="button"
              onClick={generateFy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <CalendarPlus className="h-4 w-4" /> Generate FY
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Financial Years */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {financialYears.map((fy) => (
          <div key={fy._id} className="rounded-xl bg-white border border-slate-200 p-4 shadow-sm flex items-center justify-between">
            <div>
              <div className="font-bold text-slate-900">{fy.name}</div>
              <div className="text-xs text-slate-500">
                {formatDate(fy.startDate)} → {formatDate(fy.endDate)}
              </div>
              <div className="mt-2">
                <StatusBadge status={fy.status} />
              </div>
            </div>
            {fy.status === 'OPEN' && can('PERIOD_MANAGE') && (
              <button
                type="button"
                onClick={() => handleYearEndClose(fy._id)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Year-End Close
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Pre-close Checklist Modal / Card */}
      {checklist && (
        <div className="rounded-xl bg-white border border-indigo-200 p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">
              Pre-Close Checklist: {checklist.periodName}
            </h2>
            <button
              type="button"
              onClick={() => setChecklist(null)}
              className="text-xs text-slate-500 hover:underline"
            >
              Dismiss
            </button>
          </div>
          {checklist.blockingErrors.length === 0 ? (
            <div className="flex items-center gap-2 text-sm text-emerald-700">
              <CheckCircle2 className="h-4 w-4" /> No blocking errors. Period is ready to close.
            </div>
          ) : (
            <div className="space-y-1.5">
              {checklist.blockingErrors.map((b) => (
                <div key={b.code} className="flex items-center gap-2 text-sm text-rose-700">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  <span>
                    <strong>Blocking ({b.code}):</strong> {b.message}
                  </span>
                </div>
              ))}
            </div>
          )}
          {checklist.warnings.map((w) => (
            <div key={w.code} className="text-xs text-amber-700 bg-amber-50 px-3 py-1.5 rounded">
              Warning ({w.code}): {w.message}
            </div>
          ))}
          {checklist.canClose && can('PERIOD_MANAGE') && (
            <button
              type="button"
              onClick={() => runAction(checklist.periodId, 'close')}
              className="px-4 py-2 rounded-lg bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              Confirm Close Period
            </button>
          )}
        </div>
      )}

      {/* Periods Table */}
      <div className="rounded-xl bg-white border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3 text-left">#</th>
              <th className="px-4 py-3 text-left">Period</th>
              <th className="px-4 py-3 text-left">Start Date</th>
              <th className="px-4 py-3 text-left">End Date</th>
              <th className="px-4 py-3 text-left">Status</th>
              <th className="px-4 py-3 text-left">Latest Audit Note</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {periods.map((p) => {
              const lastHist = p.history?.[p.history.length - 1];
              return (
                <tr key={p._id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono text-slate-500">{p.periodNumber}</td>
                  <td className="px-4 py-2.5 font-semibold text-slate-800">{p.name}</td>
                  <td className="px-4 py-2.5 text-slate-600">{formatDate(p.startDate)}</td>
                  <td className="px-4 py-2.5 text-slate-600">{formatDate(p.endDate)}</td>
                  <td className="px-4 py-2.5">
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-500">
                    {lastHist ? `${lastHist.action} by ${lastHist.actorName}` : '—'}
                    {p.reopenReason ? ` (${p.reopenReason})` : ''}
                  </td>
                  <td className="px-4 py-2.5 text-right space-x-2 whitespace-nowrap">
                    {p.status === 'UPCOMING' && can('PERIOD_MANAGE') && (
                      <button
                        type="button"
                        onClick={() => runAction(p._id, 'open')}
                        className="text-xs font-medium text-emerald-700 hover:underline"
                      >
                        Open
                      </button>
                    )}
                    {p.status === 'OPEN' && can('PERIOD_MANAGE') && (
                      <button
                        type="button"
                        onClick={() => checkBeforeClose(p._id)}
                        className="text-xs font-medium text-amber-700 hover:underline"
                      >
                        Close Checks
                      </button>
                    )}
                    {p.status === 'CLOSED' && can('PERIOD_MANAGE') && (
                      <button
                        type="button"
                        onClick={() => runAction(p._id, 'lock')}
                        className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 hover:underline"
                      >
                        <Lock className="h-3 w-3" /> Lock
                      </button>
                    )}
                    {p.status === 'CLOSED' && can('PERIOD_REOPEN') && (
                      <button
                        type="button"
                        onClick={() => handleReopen(p._id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
                      >
                        <RotateCcw className="h-3 w-3" /> Reopen
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

