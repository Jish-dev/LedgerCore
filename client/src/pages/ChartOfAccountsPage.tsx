import React, { useEffect, useState } from 'react';
import { Download, FolderTree, List, Lock, Plus, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, extractErrorMessage } from '../services/api';
import { AccountItem } from '../types';
import { formatDate, formatMoney } from '../utils/money';

export const ChartOfAccountsPage: React.FC = () => {
  const { erpContext, can } = useAuth();
  const [flat, setFlat] = useState<AccountItem[]>([]);
  const [tree, setTree] = useState<AccountItem[]>([]);
  const [viewMode, setViewMode] = useState<'tree' | 'flat'>('tree');
  const [search, setSearch] = useState('');
  const [classification, setClassification] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Create/Edit Modal
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<AccountItem | null>(null);
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formClass, setFormClass] = useState<AccountItem['classification']>('EXPENSE');
  const [formType, setFormType] = useState('Operating Expense');
  const [formParentId, setFormParentId] = useState('');
  const [formIsPosting, setFormIsPosting] = useState(true);
  const [formDesc, setFormDesc] = useState('');

  // Ledger Drawer
  const [ledgerData, setLedgerData] = useState<{
    account: AccountItem;
    openingBalanceMinor: number;
    closingBalanceMinor: number;
    transactions: Array<{
      journalNumber: string;
      journalDate: string;
      description: string;
      narration?: string;
      debitMinor: number;
      creditMinor: number;
      runningBalanceMinor: number;
    }>;
  } | null>(null);

  const cur = erpContext?.company?.baseCurrency || 'USD';

  const loadAccounts = async () => {
    setLoading(true);
    setError('');
    try {
      const params: Record<string, string> = {};
      if (search) params.search = search;
      if (classification) params.classification = classification;
      const res = await api.get('/accounting/accounts', { params });
      setFlat(res.data.data.flat);
      setTree(res.data.data.tree);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAccounts();
  }, [classification]);

  const openCreateModal = () => {
    setEditing(null);
    setFormCode('');
    setFormName('');
    setFormClass('EXPENSE');
    setFormType('Operating Expense');
    setFormParentId('');
    setFormIsPosting(true);
    setFormDesc('');
    setShowModal(true);
  };

  const openEditModal = (acc: AccountItem) => {
    setEditing(acc);
    setFormCode(acc.code);
    setFormName(acc.name);
    setFormClass(acc.classification);
    setFormType(acc.accountType);
    setFormParentId(acc.parentId || '');
    setFormIsPosting(acc.isPosting);
    setFormDesc(acc.description || '');
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      if (editing) {
        await api.put(`/accounting/accounts/${editing._id}`, {
          name: formName,
          accountType: formType,
          parentId: formParentId || null,
          description: formDesc,
          isPosting: formIsPosting,
        });
      } else {
        await api.post('/accounting/accounts', {
          code: formCode,
          name: formName,
          classification: formClass,
          accountType: formType,
          parentId: formParentId || null,
          isPosting: formIsPosting,
          description: formDesc,
        });
      }
      setShowModal(false);
      await loadAccounts();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const toggleActive = async (acc: AccountItem) => {
    setError('');
    try {
      await api.put(`/accounting/accounts/${acc._id}`, { isActive: !acc.isActive });
      await loadAccounts();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleDelete = async (acc: AccountItem) => {
    setError('');
    try {
      await api.delete(`/accounting/accounts/${acc._id}`);
      await loadAccounts();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const openLedger = async (acc: AccountItem) => {
    setError('');
    try {
      const res = await api.get(`/accounting/accounts/${acc._id}/ledger`);
      setLedgerData(res.data.data);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const exportCsv = async () => {
    const res = await api.get('/accounting/accounts/export', { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'chart-of-accounts.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const flattenedTree = (nodes: AccountItem[]): AccountItem[] => {
    const out: AccountItem[] = [];
    const walk = (arr: AccountItem[]) => {
      for (const n of arr) {
        out.push(n);
        if (n.children && n.children.length > 0) walk(n.children);
      }
    };
    walk(nodes);
    return out;
  };

  const rowsToRender = viewMode === 'tree' && !search && !classification ? flattenedTree(tree) : flat;
  const groupAccounts = flat.filter((a) => !a.isPosting);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Chart of Accounts</h1>
          <p className="text-sm text-slate-500">
            Hierarchical general ledger structure with real-time posted balances
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" /> Export CSV
          </button>
          {can('COA_MANAGE') && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" /> New Account
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadAccounts()}
              placeholder="Search code or name..."
              className="pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 text-sm w-60"
            />
          </div>
          <select
            value={classification}
            onChange={(e) => setClassification(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          >
            <option value="">All Classifications</option>
            <option value="ASSET">Assets</option>
            <option value="LIABILITY">Liabilities</option>
            <option value="EQUITY">Equity</option>
            <option value="REVENUE">Revenue</option>
            <option value="EXPENSE">Expenses</option>
          </select>
          <button
            type="button"
            onClick={loadAccounts}
            className="px-3 py-1.5 rounded-lg bg-slate-100 text-sm font-medium text-slate-700 hover:bg-slate-200"
          >
            Apply
          </button>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden">
          <button
            type="button"
            onClick={() => setViewMode('tree')}
            className={`px-3 py-1.5 text-xs font-medium inline-flex items-center gap-1 ${
              viewMode === 'tree' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-700'
            }`}
          >
            <FolderTree className="h-3.5 w-3.5" /> Hierarchy
          </button>
          <button
            type="button"
            onClick={() => setViewMode('flat')}
            className={`px-3 py-1.5 text-xs font-medium inline-flex items-center gap-1 ${
              viewMode === 'flat' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-700'
            }`}
          >
            <List className="h-3.5 w-3.5" /> Flat
          </button>
        </div>
      </div>

      <div className="rounded-xl bg-white border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3 text-left">Code</th>
              <th className="px-4 py-3 text-left">Account Name</th>
              <th className="px-4 py-3 text-left">Class</th>
              <th className="px-4 py-3 text-left">Type</th>
              <th className="px-4 py-3 text-left">Normal</th>
              <th className="px-4 py-3 text-right">Balance</th>
              <th className="px-4 py-3 text-left">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                  Loading accounts...
                </td>
              </tr>
            ) : (
              rowsToRender.map((acc) => (
                <tr key={acc._id} className={!acc.isPosting ? 'bg-slate-50/70 font-semibold' : 'hover:bg-slate-50'}>
                  <td className="px-4 py-2.5 font-mono text-slate-800">{acc.code}</td>
                  <td className="px-4 py-2.5">
                    <div
                      style={{ paddingLeft: viewMode === 'tree' ? `${acc.level * 18}px` : '0px' }}
                      className="flex items-center gap-2"
                    >
                      <span>{acc.name}</span>
                      {acc.isSystem && (
                        <span title="System-controlled account" className="text-slate-400">
                          <Lock className="h-3 w-3" />
                        </span>
                      )}
                      {!acc.isPosting && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 font-medium">
                          GROUP
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">{acc.classification}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">{acc.accountType}</td>
                  <td className="px-4 py-2.5 text-xs font-mono text-slate-600">{acc.normalBalance}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {formatMoney(acc.balanceMinor, cur)}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`text-xs px-2 py-0.5 rounded font-medium ${
                        acc.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {acc.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right space-x-2 whitespace-nowrap">
                    {acc.isPosting && (
                      <button
                        type="button"
                        onClick={() => openLedger(acc)}
                        className="text-xs font-medium text-indigo-600 hover:underline"
                      >
                        Ledger
                      </button>
                    )}
                    {can('COA_MANAGE') && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(acc)}
                          className="text-xs font-medium text-slate-600 hover:underline"
                        >
                          Edit
                        </button>
                        {!acc.isSystem && (
                          <>
                            <button
                              type="button"
                              onClick={() => toggleActive(acc)}
                              className="text-xs font-medium text-amber-700 hover:underline"
                            >
                              {acc.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(acc)}
                              className="text-rose-600 hover:text-rose-800 inline-flex items-center"
                              title="Delete account"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-4">
              {editing ? `Edit Account ${editing.code}` : 'Create Account / Group'}
            </h2>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Account Code</label>
                  <input
                    required
                    disabled={Boolean(editing)}
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                    placeholder="e.g. 5250"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Classification</label>
                  <select
                    disabled={Boolean(editing)}
                    value={formClass}
                    onChange={(e) => setFormClass(e.target.value as AccountItem['classification'])}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                  >
                    <option value="ASSET">ASSET</option>
                    <option value="LIABILITY">LIABILITY</option>
                    <option value="EQUITY">EQUITY</option>
                    <option value="REVENUE">REVENUE</option>
                    <option value="EXPENSE">EXPENSE</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Account Name</label>
                <input
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Account Type</label>
                  <input
                    required
                    value={formType}
                    onChange={(e) => setFormType(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Parent Group</label>
                  <select
                    value={formParentId}
                    onChange={(e) => setFormParentId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">None (Top Level)</option>
                    {groupAccounts
                      .filter((g) => g.classification === formClass && g._id !== editing?._id)
                      .map((g) => (
                        <option key={g._id} value={g._id}>
                          {g.code} — {g.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  disabled={Boolean(editing?.isSystem)}
                  checked={formIsPosting}
                  onChange={(e) => setFormIsPosting(e.target.checked)}
                />
                Posting Eligible Account (uncheck to create an Account Group/Header)
              </label>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  Save Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Account Ledger Modal */}
      {ledgerData && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-4xl max-h-[85vh] flex flex-col rounded-xl bg-white shadow-xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {ledgerData.account.code} — {ledgerData.account.name}
                </h2>
                <p className="text-xs text-slate-500">
                  Normal Balance: {ledgerData.account.normalBalance} · Closing Balance:{' '}
                  <strong>{formatMoney(ledgerData.closingBalanceMinor, cur)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLedgerData(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium"
              >
                Close
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 sticky top-0">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Date</th>
                    <th className="px-4 py-2.5 text-left">Journal #</th>
                    <th className="px-4 py-2.5 text-left">Narration</th>
                    <th className="px-4 py-2.5 text-right">Debit</th>
                    <th className="px-4 py-2.5 text-right">Credit</th>
                    <th className="px-4 py-2.5 text-right">Running Bal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ledgerData.transactions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        No posted transactions for this account yet.
                      </td>
                    </tr>
                  ) : (
                    ledgerData.transactions.map((tx, idx) => (
                      <tr key={idx}>
                        <td className="px-4 py-2 text-slate-600">{formatDate(tx.journalDate)}</td>
                        <td className="px-4 py-2 font-mono text-indigo-700">{tx.journalNumber}</td>
                        <td className="px-4 py-2 text-slate-800">{tx.narration || tx.description}</td>
                        <td className="px-4 py-2 text-right font-mono">
                          {tx.debitMinor ? formatMoney(tx.debitMinor, cur) : '—'}
                        </td>
                        <td className="px-4 py-2 text-right font-mono">
                          {tx.creditMinor ? formatMoney(tx.creditMinor, cur) : '—'}
                        </td>
                        <td className="px-4 py-2 text-right font-mono font-semibold">
                          {formatMoney(tx.runningBalanceMinor, cur)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

