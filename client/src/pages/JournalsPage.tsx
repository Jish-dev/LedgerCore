import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Eye, Plus, RotateCcw, Search } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { api, extractErrorMessage } from '../services/api';
import { JournalItem } from '../types';
import { formatDate, formatMoney } from '../utils/money';

export const JournalsPage: React.FC = () => {
  const { erpContext, can } = useAuth();
  const [items, setItems] = useState<JournalItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selected, setSelected] = useState<JournalItem | null>(null);
  const [reverseTarget, setReverseTarget] = useState<JournalItem | null>(null);
  const [reverseReason, setReverseReason] = useState('');

  const cur = erpContext?.company?.baseCurrency || 'USD';

  const loadJournals = async (p = page) => {
    setLoading(true);
    setError('');
    try {
      const params: Record<string, string | number> = { page: p, limit: 20 };
      if (search) params.search = search;
      if (statusFilter) params.status = statusFilter;
      if (sourceFilter) params.sourceModule = sourceFilter;
      const res = await api.get('/accounting/journals', { params });
      setItems(res.data.data.items);
      setTotal(res.data.data.total);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadJournals(page);
  }, [page, statusFilter, sourceFilter]);

  const openDetail = async (id: string) => {
    try {
      const res = await api.get(`/accounting/journals/${id}`);
      setSelected(res.data.data);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const runAction = async (id: string, action: 'submit' | 'approve' | 'post') => {
    setError('');
    try {
      await api.post(`/accounting/journals/${id}/${action}`);
      await loadJournals(page);
      if (selected && selected._id === id) await openDetail(id);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleReject = async (id: string) => {
    const reason = window.prompt('Enter rejection reason:');
    if (!reason) return;
    setError('');
    try {
      await api.post(`/accounting/journals/${id}/reject`, { reason });
      await loadJournals(page);
      if (selected && selected._id === id) await openDetail(id);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleReverse = async () => {
    if (!reverseTarget || !reverseReason.trim()) return;
    setError('');
    try {
      await api.post(`/accounting/journals/${reverseTarget._id}/reverse`, {
        reason: reverseReason,
      });
      setReverseTarget(null);
      setReverseReason('');
      await loadJournals(page);
      if (selected && selected._id === reverseTarget._id) await openDetail(reverseTarget._id);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const exportCsv = async () => {
    const res = await api.get('/accounting/journals/export', { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'journals.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Journal Register</h1>
          <p className="text-sm text-slate-500">
            Central double-entry ledger across manual adjustments and ERP integrations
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
          {can('JOURNAL_CREATE') && (
            <Link
              to="/accounting/manual-journals"
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" /> New Manual Journal
            </Link>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 bg-white p-4 rounded-xl border border-slate-200">
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadJournals(1)}
            placeholder="Number, reference, description..."
            className="pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 text-sm w-64"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="PENDING_APPROVAL">Pending Approval</option>
          <option value="APPROVED">Approved</option>
          <option value="POSTED">Posted</option>
          <option value="REJECTED">Rejected</option>
          <option value="REVERSED">Reversed</option>
        </select>
        <select
          value={sourceFilter}
          onChange={(e) => {
            setPage(1);
            setSourceFilter(e.target.value);
          }}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
        >
          <option value="">All Sources</option>
          <option value="MANUAL">Manual</option>
          <option value="SALES_INVOICE">Sales Invoice</option>
          <option value="CUSTOMER_RECEIPT">Customer Receipt</option>
          <option value="PURCHASE_BILL">Purchase Bill</option>
          <option value="SUPPLIER_PAYMENT">Supplier Payment</option>
          <option value="INVENTORY_COGS">Inventory COGS</option>
          <option value="EXPENSE">Expense</option>
          <option value="DEPRECIATION">Depreciation</option>
          <option value="OPENING_BALANCE">Opening Balance</option>
          <option value="REVERSAL">Reversal</option>
        </select>
        <button
          type="button"
          onClick={() => loadJournals(1)}
          className="px-3 py-1.5 rounded-lg bg-slate-100 text-sm font-medium text-slate-700 hover:bg-slate-200"
        >
          Search
        </button>
      </div>

      <div className="rounded-xl bg-white border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3 text-left">Journal #</th>
              <th className="px-4 py-3 text-left">Date</th>
              <th className="px-4 py-3 text-left">Source</th>
              <th className="px-4 py-3 text-left">Reference</th>
              <th className="px-4 py-3 text-left">Description</th>
              <th className="px-4 py-3 text-right">Debit</th>
              <th className="px-4 py-3 text-right">Credit</th>
              <th className="px-4 py-3 text-left">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                  Loading journals...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                  No journals match your filters.
                </td>
              </tr>
            ) : (
              items.map((j) => (
                <tr key={j._id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono font-medium text-indigo-700">
                    {j.journalNumber}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{formatDate(j.journalDate)}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">{j.sourceModule}</td>
                  <td className="px-4 py-2.5 text-xs font-mono text-slate-600">
                    {j.referenceNumber || '—'}
                  </td>
                  <td className="px-4 py-2.5 text-slate-800 max-w-xs truncate">{j.description}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {formatMoney(j.totalDebitMinor, cur)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {formatMoney(j.totalCreditMinor, cur)}
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusBadge status={j.status} />
                  </td>
                  <td className="px-4 py-2.5 text-right space-x-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openDetail(j._id)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
                    >
                      <Eye className="h-3.5 w-3.5" /> View
                    </button>
                    {j.status === 'DRAFT' && can('JOURNAL_SUBMIT') && (
                      <button
                        type="button"
                        onClick={() => runAction(j._id, 'submit')}
                        className="text-xs font-medium text-amber-700 hover:underline"
                      >
                        Submit
                      </button>
                    )}
                    {j.status === 'PENDING_APPROVAL' && can('JOURNAL_APPROVE') && (
                      <>
                        <button
                          type="button"
                          onClick={() => runAction(j._id, 'approve')}
                          className="text-xs font-medium text-emerald-700 hover:underline"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReject(j._id)}
                          className="text-xs font-medium text-rose-700 hover:underline"
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {j.status === 'APPROVED' && can('JOURNAL_POST') && (
                      <button
                        type="button"
                        onClick={() => runAction(j._id, 'post')}
                        className="text-xs font-medium text-emerald-700 hover:underline"
                      >
                        Post
                      </button>
                    )}
                    {j.status === 'POSTED' && can('JOURNAL_REVERSE') && (
                      <button
                        type="button"
                        onClick={() => setReverseTarget(j)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-purple-700 hover:underline"
                      >
                        <RotateCcw className="h-3 w-3" /> Reverse
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>Total journals: {total}</span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="px-3 py-1 rounded border border-slate-300 bg-white disabled:opacity-50"
          >
            Previous
          </button>
          <span className="px-2 py-1">Page {page}</span>
          <button
            type="button"
            disabled={page * 20 >= total}
            onClick={() => setPage((p) => p + 1)}
            className="px-3 py-1 rounded border border-slate-300 bg-white disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </div>

      {/* Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-xl bg-white shadow-xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-3">
                  <h2 className="text-lg font-bold font-mono text-slate-900">
                    {selected.journalNumber}
                  </h2>
                  <StatusBadge status={selected.status} />
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Date: {formatDate(selected.journalDate)} · Source: {selected.sourceModule} · Ref:{' '}
                  {selected.referenceNumber || '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium"
              >
                Close
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              <div className="text-sm text-slate-700">
                <strong className="text-slate-900">Description:</strong> {selected.description}
              </div>

              <table className="w-full text-sm border border-slate-200 rounded-lg overflow-hidden">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2 text-left">#</th>
                    <th className="px-3 py-2 text-left">Account</th>
                    <th className="px-3 py-2 text-left">Narration</th>
                    <th className="px-3 py-2 text-right">Debit</th>
                    <th className="px-3 py-2 text-right">Credit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selected.lines.map((l) => (
                    <tr key={l.lineNumber}>
                      <td className="px-3 py-2 text-slate-500">{l.lineNumber}</td>
                      <td className="px-3 py-2 font-medium text-slate-800">
                        <span className="font-mono text-xs text-slate-500 mr-1.5">
                          {l.accountCode}
                        </span>
                        {l.accountName}
                      </td>
                      <td className="px-3 py-2 text-slate-600">{l.narration || '—'}</td>
                      <td className="px-3 py-2 text-right font-mono">
                        {l.debitMinor ? formatMoney(l.debitMinor, cur) : '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono">
                        {l.creditMinor ? formatMoney(l.creditMinor, cur) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-50 font-semibold">
                  <tr>
                    <td colSpan={3} className="px-3 py-2 text-right">
                      Totals
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {formatMoney(selected.totalDebitMinor, cur)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {formatMoney(selected.totalCreditMinor, cur)}
                    </td>
                  </tr>
                </tfoot>
              </table>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
                  Audit History
                </h3>
                <div className="space-y-1.5 text-xs">
                  {selected.auditHistory.map((h, i) => (
                    <div key={i} className="flex justify-between bg-slate-50 px-3 py-2 rounded">
                      <span>
                        <strong>{h.action}</strong> by {h.actorName} ({h.actorRole})
                        {h.notes ? ` — ${h.notes}` : ''}
                      </span>
                      <span className="text-slate-500">{new Date(h.timestamp).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(reverseTarget)}
        title={`Reverse Journal ${reverseTarget?.journalNumber || ''}`}
        message="Reversing a posted journal creates an equal and opposite posted reversal journal and marks the original entry REVERSED."
        confirmLabel="Post Reversal"
        danger
        onCancel={() => {
          setReverseTarget(null);
          setReverseReason('');
        }}
        onConfirm={handleReverse}
      >
        <input
          required
          value={reverseReason}
          onChange={(e) => setReverseReason(e.target.value)}
          placeholder="Mandatory reversal reason..."
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </ConfirmDialog>
    </div>
  );
};

