import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, Play, ShieldAlert, Upload } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { api, extractErrorMessage } from '../services/api';
import { AccountItem } from '../types';
import { formatDate, formatMoney } from '../utils/money';

export const CutoverPage: React.FC = () => {
  const { erpContext, can } = useAuth();
  const [cutoverCompleted, setCutoverCompleted] = useState(false);
  const [sessions, setSessions] = useState<any[]>([]);
  const [activeSession, setActiveSession] = useState<any>(null);
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [cutoverDate, setCutoverDate] = useState(new Date().toISOString().slice(0, 10));
  const [csvText, setCsvText] = useState('');
  const [error, setError] = useState('');

  const cur = erpContext?.company?.baseCurrency || 'USD';

  const load = async () => {
    setError('');
    try {
      const [sessRes, accRes] = await Promise.all([
        api.get('/accounting/cutover/sessions'),
        api.get('/accounting/accounts', { params: { isPosting: 'true', isActive: 'true' } }),
      ]);
      setCutoverCompleted(sessRes.data.data.cutoverCompleted);
      setSessions(sessRes.data.data.sessions);
      if (sessRes.data.data.sessions.length > 0 && !activeSession) {
        setActiveSession(sessRes.data.data.sessions[0]);
      }
      setAccounts(accRes.data.data.flat);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const downloadTemplate = async () => {
    const res = await api.get('/accounting/cutover/template', { responseType: 'text' });
    setCsvText(res.data);
    const blob = new Blob([res.data], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cutover-opening-balances-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const prepareSession = async () => {
    if (!erpContext?.branches?.[0]) return;
    setError('');
    try {
      const res = await api.post('/accounting/cutover/sessions', {
        branchId: erpContext.branches[0]._id,
        cutoverDate,
      });
      setActiveSession(res.data.data);
      await load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const uploadRows = async () => {
    if (!activeSession || !csvText.trim()) return;
    setError('');
    try {
      const res = await api.post(`/accounting/cutover/sessions/${activeSession._id}/upload`, {
        csvText,
      });
      setActiveSession(res.data.data);
      await load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const updateRowMapping = async (rowIndex: number, targetAccountId: string) => {
    if (!activeSession) return;
    setError('');
    try {
      const res = await api.post(`/accounting/cutover/sessions/${activeSession._id}/map`, {
        mappings: [{ rowIndex, targetAccountId }],
      });
      setActiveSession(res.data.data);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const runStage = async (endpoint: 'validate' | 'approve' | 'post') => {
    if (!activeSession) return;
    setError('');
    try {
      const res = await api.post(`/accounting/cutover/sessions/${activeSession._id}/${endpoint}`);
      setActiveSession(endpoint === 'post' ? res.data.data.cutover : res.data.data);
      await load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Cutover & Opening Balance Migration</h1>
          <p className="text-sm text-slate-500">
            9-stage controlled opening balance migration with validation, subledger linking, and atomic posting
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={downloadTemplate}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" /> Download & Load Template
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {cutoverCompleted && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-5 py-4 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-5 w-5" />
          <span>Opening balance cutover has been completed and posted for this accounting book.</span>
        </div>
      )}

      {/* Stage 1: Prepare Session */}
      {!cutoverCompleted && can('CUTOVER_MANAGE') && (
        <div className="rounded-xl bg-white border border-slate-200 p-5 flex flex-wrap items-end gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Cutover Date</label>
            <input
              type="date"
              value={cutoverDate}
              onChange={(e) => setCutoverDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="button"
            onClick={prepareSession}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <Play className="h-4 w-4" /> Start New Cutover Session
          </button>
        </div>
      )}

      {/* Sessions list */}
      {sessions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {sessions.map((s) => (
            <button
              key={s._id}
              type="button"
              onClick={() => setActiveSession(s)}
              className={`px-3 py-2 rounded-lg border text-xs ${
                activeSession?._id === s._id
                  ? 'border-indigo-600 bg-indigo-50'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <span className="font-semibold">Cutover {formatDate(s.cutoverDate)}</span>{' '}
              <StatusBadge status={s.status} />
            </button>
          ))}
        </div>
      )}

      {activeSession && (
        <div className="space-y-6">
          {/* Upload CSV */}
          {activeSession.status !== 'COMPLETED' && can('CUTOVER_MANAGE') && (
            <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-800">
                  Stage 3: Upload Opening Balance CSV
                </h2>
                <span className="text-xs text-slate-500">Stage {activeSession.stage} / 9</span>
              </div>
              <textarea
                rows={6}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="Paste CSV or click 'Download & Load Template' above..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
              />
              <button
                type="button"
                onClick={uploadRows}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
              >
                <Upload className="h-3.5 w-3.5" /> Upload Opening Rows
              </button>
            </div>
          )}

          {/* Validation Errors */}
          {activeSession.validationErrors?.length > 0 && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 space-y-1">
              <div className="font-semibold text-sm text-rose-800 flex items-center gap-1.5">
                <ShieldAlert className="h-4 w-4" /> Validation Errors
              </div>
              {activeSession.validationErrors.map((errMsg: string, idx: number) => (
                <div key={idx} className="text-xs text-rose-700">
                  • {errMsg}
                </div>
              ))}
            </div>
          )}

          {/* Preview & Account Mapping Table */}
          {activeSession.rows?.length > 0 && (
            <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
              <div className="px-5 py-3 bg-slate-50 border-b flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase text-slate-600">
                  Opening Balances Preview ({activeSession.rows.length} rows)
                </span>
                <div className="text-xs font-mono">
                  Dr: <strong>{formatMoney(activeSession.totalDebitMinor || 0, cur)}</strong> | Cr:{' '}
                  <strong>{formatMoney(activeSession.totalCreditMinor || 0, cur)}</strong>
                </div>
              </div>
              <table className="w-full text-xs">
                <thead className="border-b text-slate-500 bg-white">
                  <tr>
                    <th className="px-3 py-2 text-left">#</th>
                    <th className="px-3 py-2 text-left">Legacy Account</th>
                    <th className="px-3 py-2 text-left">Category</th>
                    <th className="px-3 py-2 text-left">Mapped Target Account</th>
                    <th className="px-3 py-2 text-right">Debit</th>
                    <th className="px-3 py-2 text-right">Credit</th>
                    <th className="px-3 py-2 text-left">Row Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeSession.rows.map((r: any) => (
                    <tr key={r.rowIndex}>
                      <td className="px-3 py-2">{r.rowIndex}</td>
                      <td className="px-3 py-2">
                        <div className="font-mono font-semibold">{r.legacyCode}</div>
                        <div className="text-slate-500">{r.legacyName}</div>
                      </td>
                      <td className="px-3 py-2">{r.category}</td>
                      <td className="px-3 py-2">
                        <select
                          disabled={activeSession.status === 'COMPLETED'}
                          value={r.targetAccountId || ''}
                          onChange={(e) => updateRowMapping(r.rowIndex, e.target.value)}
                          className="rounded border border-slate-300 px-2 py-1 text-xs"
                        >
                          <option value="">Select target account...</option>
                          {accounts.map((a) => (
                            <option key={a._id} value={a._id}>
                              {a.code} — {a.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2 text-right font-mono">
                        {formatMoney(r.debitMinor, cur)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono">
                        {formatMoney(r.creditMinor, cur)}
                      </td>
                      <td className="px-3 py-2">
                        {r.errors?.length > 0 ? (
                          <span className="text-rose-700">{r.errors.join('; ')}</span>
                        ) : (
                          <span className="text-emerald-700">OK</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {activeSession.status !== 'COMPLETED' && can('CUTOVER_MANAGE') && (
                <div className="p-4 bg-slate-50 border-t flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => runStage('validate')}
                    className="px-4 py-2 rounded-lg bg-sky-600 text-xs font-semibold text-white"
                  >
                    Validate Migration
                  </button>
                  <button
                    type="button"
                    disabled={activeSession.status !== 'VALIDATED'}
                    onClick={() => runStage('approve')}
                    className="px-4 py-2 rounded-lg bg-amber-600 text-xs font-semibold text-white disabled:opacity-40"
                  >
                    Approve Cutover
                  </button>
                  <button
                    type="button"
                    disabled={activeSession.status !== 'APPROVED'}
                    onClick={() => runStage('post')}
                    className="px-4 py-2 rounded-lg bg-emerald-600 text-xs font-semibold text-white disabled:opacity-40"
                  >
                    Post Opening Journal & Finalize
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

