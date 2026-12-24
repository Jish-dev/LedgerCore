import React, { useEffect, useState } from 'react';
import { CheckCircle2, RotateCcw, Sparkles, Upload } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { api, extractErrorMessage } from '../services/api';
import { AccountItem } from '../types';
import { formatDate, formatMoney, parseDecimalToMinor } from '../utils/money';

export const ReconciliationPage: React.FC = () => {
  const { erpContext, can } = useAuth();
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [statements, setStatements] = useState<any[]>([]);
  const [workspace, setWorkspace] = useState<any>(null);
  const [selectedStmtLineIds, setSelectedStmtLineIds] = useState<string[]>([]);
  const [selectedErpLineIds, setSelectedErpLineIds] = useState<string[]>([]);
  const [error, setError] = useState('');

  // Import Form
  const [showImport, setShowImport] = useState(false);
  const [accountId, setAccountId] = useState('');
  const [statementName, setStatementName] = useState('Bank Statement - Current Month');
  const [startDate, setStartDate] = useState(
    new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1))
      .toISOString()
      .slice(0, 10)
  );
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10));
  const [openingBal, setOpeningBal] = useState('0.00');
  const [closingBal, setClosingBal] = useState('0.00');
  const [csvText, setCsvText] = useState(
    'date,reference,description,amount\n2026-12-01,DEP-001,Customer wire receipt,1500.00\n2026-12-02,FEE-01,Monthly bank service charge,-25.00'
  );

  const cur = erpContext?.company?.baseCurrency || 'USD';

  const loadAll = async () => {
    setError('');
    try {
      const [accRes, stmtRes] = await Promise.all([
        api.get('/accounting/accounts', { params: { isPosting: 'true', isActive: 'true' } }),
        api.get('/accounting/reconciliation/statements'),
      ]);
      const bankAccs = (accRes.data.data.flat as AccountItem[]).filter(
        (a) => a.accountType === 'Bank' || a.accountType === 'Cash'
      );
      setAccounts(bankAccs);
      if (bankAccs.length > 0 && !accountId) setAccountId(bankAccs[0]._id);
      setStatements(stmtRes.data.data);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const loadWorkspace = async (id: string) => {
    setError('');
    try {
      const res = await api.get(`/accounting/reconciliation/statements/${id}`);
      setWorkspace(res.data.data);
      setSelectedStmtLineIds([]);
      setSelectedErpLineIds([]);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await api.post('/accounting/reconciliation/statements/import', {
        accountId,
        statementName,
        startDate,
        endDate,
        openingBalanceMinor: parseDecimalToMinor(openingBal, 2),
        closingBalanceMinor: parseDecimalToMinor(closingBal, 2),
        csvText,
      });
      setShowImport(false);
      await loadAll();
      await loadWorkspace(res.data.data.statement._id);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleAutoMatch = async () => {
    if (!workspace) return;
    setError('');
    try {
      await api.post(`/accounting/reconciliation/statements/${workspace.statement._id}/auto-match`);
      await loadWorkspace(workspace.statement._id);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleManualMatch = async () => {
    if (!workspace || selectedStmtLineIds.length === 0 || selectedErpLineIds.length === 0) return;
    setError('');
    try {
      const erpRefs = workspace.erpTransactions
        .filter((t: any) => selectedErpLineIds.includes(t.lineId))
        .map((t: any) => ({
          journalId: t.journalId,
          lineId: t.lineId,
          amountMinor: t.remainingAmountMinor,
        }));
      await api.post(
        `/accounting/reconciliation/statements/${workspace.statement._id}/manual-match`,
        {
          statementLineIds: selectedStmtLineIds,
          erpLineRefs: erpRefs,
        }
      );
      await loadWorkspace(workspace.statement._id);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleCreateAdjustment = async (lineId: string, description: string) => {
    if (!workspace || !erpContext?.branches?.[0]) return;
    const counterCode = window.prompt(
      'Enter counter account ID (e.g. from Bank Charges or Other Income) or leave blank for default Bank Charges/Expense:'
    );
    setError('');
    try {
      const allAccRes = await api.get('/accounting/accounts', { params: { isPosting: 'true' } });
      const allPosting = allAccRes.data.data.flat as AccountItem[];
      const fallback = allPosting.find((a) => a.code === '5300') || allPosting[0];
      const counterAccountId = counterCode?.trim() || fallback._id;

      await api.post(
        `/accounting/reconciliation/statements/${workspace.statement._id}/lines/${lineId}/adjust`,
        {
          branchId: erpContext.branches[0]._id,
          counterAccountId,
          description: description || 'Bank statement adjustment entry',
        }
      );
      await loadWorkspace(workspace.statement._id);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleFinalize = async () => {
    if (!workspace) return;
    setError('');
    try {
      await api.post(`/accounting/reconciliation/statements/${workspace.statement._id}/finalize`);
      await loadAll();
      await loadWorkspace(workspace.statement._id);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleReverse = async () => {
    if (!workspace) return;
    const reason = window.prompt('Reason to reverse reconciliation:');
    if (!reason) return;
    setError('');
    try {
      await api.post(`/accounting/reconciliation/statements/${workspace.statement._id}/reverse`, {
        reason,
      });
      await loadAll();
      await loadWorkspace(workspace.statement._id);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Bank & Account Reconciliation</h1>
          <p className="text-sm text-slate-500">
            Import bank statements, match ERP ledger entries, and post controlled adjustment journals
          </p>
        </div>
        {can('RECONCILE_MANAGE') && (
          <button
            type="button"
            onClick={() => setShowImport(!showImport)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <Upload className="h-4 w-4" /> Import Bank Statement
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {showImport && (
        <form
          onSubmit={handleImport}
          className="rounded-xl bg-white border border-slate-200 p-6 shadow-sm space-y-4"
        >
          <h2 className="font-semibold text-slate-900">Import CSV Bank Statement</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Bank Account</label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {accounts.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.code} — {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Statement Name</label>
              <input
                required
                value={statementName}
                onChange={(e) => setStatementName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Start Date</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">End Date</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Statement Opening Balance
              </label>
              <input
                value={openingBal}
                onChange={(e) => setOpeningBal(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Statement Closing Balance
              </label>
              <input
                value={closingBal}
                onChange={(e) => setClosingBal(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Statement CSV (date,reference,description,amount)
            </label>
            <textarea
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowImport(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-indigo-600 text-sm font-semibold text-white"
            >
              Import Statement
            </button>
          </div>
        </form>
      )}

      {/* Statement Selector */}
      <div className="rounded-xl bg-white border border-slate-200 p-4">
        <h2 className="text-xs font-bold uppercase text-slate-500 mb-3">Imported Statements</h2>
        <div className="flex flex-wrap gap-2">
          {statements.length === 0 ? (
            <span className="text-sm text-slate-400">No bank statements imported yet.</span>
          ) : (
            statements.map((s) => (
              <button
                key={s._id}
                type="button"
                onClick={() => loadWorkspace(s._id)}
                className={`px-3 py-2 rounded-lg border text-left text-xs ${
                  workspace?.statement?._id === s._id
                    ? 'border-indigo-600 bg-indigo-50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="font-semibold text-slate-800">{s.statementName}</div>
                <div className="text-slate-500 mt-0.5 flex items-center gap-2">
                  <span>{formatDate(s.endDate)}</span>
                  <StatusBadge status={s.status} />
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Reconciliation Workspace */}
      {workspace && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
            {[
              ['Book Balance', workspace.summary.bookBalanceMinor],
              ['Statement Balance', workspace.summary.statementBalanceMinor],
              ['Outstanding Deposits', workspace.summary.outstandingDepositsMinor],
              ['Outstanding Payments', workspace.summary.outstandingPaymentsMinor],
              ['Adjusted Bank', workspace.summary.adjustedBankBalanceMinor],
              ['Difference', workspace.summary.reconciliationDifferenceMinor],
            ].map(([lbl, val]: any) => (
              <div key={lbl} className="rounded-xl bg-white border border-slate-200 p-3">
                <div className="text-xs text-slate-500">{lbl}</div>
                <div className="font-mono font-bold text-sm mt-1">{formatMoney(val, cur)}</div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              {can('RECONCILE_MANAGE') && workspace.statement.status !== 'RECONCILED' && (
                <>
                  <button
                    type="button"
                    onClick={handleAutoMatch}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white"
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Auto-Match
                  </button>
                  <button
                    type="button"
                    onClick={handleManualMatch}
                    disabled={selectedStmtLineIds.length === 0 || selectedErpLineIds.length === 0}
                    className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40"
                  >
                    Match Selected ({selectedStmtLineIds.length} ↔ {selectedErpLineIds.length})
                  </button>
                  <button
                    type="button"
                    onClick={handleFinalize}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Finalize Reconciliation
                  </button>
                </>
              )}
              {can('RECONCILE_MANAGE') && workspace.statement.status === 'RECONCILED' && (
                <button
                  type="button"
                  onClick={handleReverse}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reverse Reconciliation
                </button>
              )}
            </div>
            <StatusBadge status={workspace.statement.status} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Bank Statement Lines */}
            <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b text-xs font-bold uppercase text-slate-600">
                Bank Statement Lines ({workspace.statementLines.length})
              </div>
              <table className="w-full text-xs">
                <thead className="border-b text-slate-500">
                  <tr>
                    <th className="px-3 py-2"></th>
                    <th className="px-3 py-2 text-left">Date</th>
                    <th className="px-3 py-2 text-left">Ref / Desc</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                    <th className="px-3 py-2 text-left">Status</th>
                    <th className="px-3 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {workspace.statementLines.map((sl: any) => (
                    <tr key={sl._id}>
                      <td className="px-3 py-2">
                        {sl.matchStatus === 'UNMATCHED' && (
                          <input
                            type="checkbox"
                            checked={selectedStmtLineIds.includes(sl._id)}
                            onChange={(e) =>
                              setSelectedStmtLineIds((prev) =>
                                e.target.checked
                                  ? [...prev, sl._id]
                                  : prev.filter((id) => id !== sl._id)
                              )
                            }
                          />
                        )}
                      </td>
                      <td className="px-3 py-2">{formatDate(sl.txDate)}</td>
                      <td className="px-3 py-2">
                        <div className="font-medium">{sl.reference || '—'}</div>
                        <div className="text-slate-500">{sl.description}</div>
                      </td>
                      <td className="px-3 py-2 text-right font-mono">
                        {formatMoney(sl.amountMinor, cur)}
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge status={sl.matchStatus} />
                      </td>
                      <td className="px-3 py-2 text-right">
                        {sl.matchStatus === 'UNMATCHED' && can('RECONCILE_MANAGE') && (
                          <button
                            type="button"
                            onClick={() => handleCreateAdjustment(sl._id, sl.description)}
                            className="text-indigo-600 hover:underline font-medium"
                          >
                            Post Adj
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* ERP Ledger Lines */}
            <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b text-xs font-bold uppercase text-slate-600">
                ERP Book Transactions ({workspace.erpTransactions.length})
              </div>
              <table className="w-full text-xs">
                <thead className="border-b text-slate-500">
                  <tr>
                    <th className="px-3 py-2"></th>
                    <th className="px-3 py-2 text-left">Date</th>
                    <th className="px-3 py-2 text-left">Journal # / Desc</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                    <th className="px-3 py-2 text-right">Unmatched</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {workspace.erpTransactions.map((tx: any) => (
                    <tr key={tx.lineId}>
                      <td className="px-3 py-2">
                        {tx.remainingAmountMinor > 0 && (
                          <input
                            type="checkbox"
                            checked={selectedErpLineIds.includes(tx.lineId)}
                            onChange={(e) =>
                              setSelectedErpLineIds((prev) =>
                                e.target.checked
                                  ? [...prev, tx.lineId]
                                  : prev.filter((id) => id !== tx.lineId)
                              )
                            }
                          />
                        )}
                      </td>
                      <td className="px-3 py-2">{formatDate(tx.journalDate)}</td>
                      <td className="px-3 py-2">
                        <div className="font-mono text-indigo-700">{tx.journalNumber}</div>
                        <div className="text-slate-500">{tx.description}</div>
                      </td>
                      <td className="px-3 py-2 text-right font-mono">
                        {formatMoney(tx.signedAmountMinor, cur)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-semibold">
                        {formatMoney(tx.remainingAmountMinor, cur)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

