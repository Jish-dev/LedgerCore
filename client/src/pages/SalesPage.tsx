import React, { useEffect, useState } from 'react';
import { Plus, RotateCcw, XCircle } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { api, extractErrorMessage } from '../services/api';
import { formatDate, formatMoney, parseDecimalToMinor } from '../utils/money';

export const SalesPage: React.FC = () => {
  const { erpContext, can } = useAuth();
  const [invoices, setInvoices] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [cancelTarget, setCancelTarget] = useState<any | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  // Form
  const [invoiceNumber, setInvoiceNumber] = useState(`INV-${Date.now().toString().slice(-5)}`);
  const [customerId, setCustomerId] = useState('');
  const [itemId, setItemId] = useState('');
  const [qty, setQty] = useState(1);
  const [unitPrice, setUnitPrice] = useState('1250.00');
  const [taxRate, setTaxRate] = useState(10);
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(
    new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  );

  const cur = erpContext?.company?.baseCurrency || 'USD';

  const load = async () => {
    setError('');
    try {
      const [invRes, custRes, itemRes] = await Promise.all([
        api.get('/erp/sales-invoices'),
        api.get('/erp/customers'),
        api.get('/erp/items'),
      ]);
      setInvoices(invRes.data.data.invoices);
      setCustomers(custRes.data.data);
      setItems(itemRes.data.data);
      if (custRes.data.data.length && !customerId) setCustomerId(custRes.data.data[0]._id);
      if (itemRes.data.data.length && !itemId) setItemId(itemRes.data.data[0]._id);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!erpContext?.branches?.[0]) return;
    setError('');
    try {
      const selectedItem = items.find((i) => i._id === itemId);
      await api.post('/erp/sales-invoices', {
        branchId: erpContext.branches[0]._id,
        invoiceNumber,
        customerId,
        invoiceDate,
        dueDate,
        lines: [
          {
            itemId: itemId || undefined,
            description: selectedItem ? selectedItem.name : 'Consulting Services',
            qty: Number(qty),
            unitPriceMinor: parseDecimalToMinor(unitPrice, 2),
            taxRatePercent: Number(taxRate),
          },
        ],
      });
      setInvoiceNumber(`INV-${Date.now().toString().slice(-5)}`);
      await load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const receivePayment = async (inv: any) => {
    if (!erpContext?.branches?.[0]) return;
    const remaining = inv.totalMinor - inv.paidMinor;
    const amtStr = window.prompt(
      `Receive payment for ${inv.invoiceNumber} (remaining ${(remaining / 100).toFixed(2)}):`,
      (remaining / 100).toFixed(2)
    );
    if (!amtStr) return;
    setError('');
    try {
      await api.post(`/erp/sales-invoices/${inv._id}/receipt`, {
        branchId: erpContext.branches[0]._id,
        receiptNumber: `RCP-${Date.now().toString().slice(-5)}`,
        receiptDate: new Date().toISOString().slice(0, 10),
        paymentMethod: 'BANK',
        amountMinor: parseDecimalToMinor(amtStr, 2),
      });
      await load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleReturn = async (inv: any) => {
    const reason = window.prompt(`Sales return reason for ${inv.invoiceNumber}:`);
    if (!reason) return;
    setError('');
    try {
      await api.post(`/erp/sales-invoices/${inv._id}/return`, { reason });
      await load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const cancelInvoice = async () => {
    if (!cancelTarget || cancelReason.trim().length < 2) return;
    setError('');
    try {
      await api.post(`/erp/sales-invoices/${cancelTarget._id}/cancel`, {
        reason: cancelReason.trim(),
      });
      setCancelTarget(null);
      setCancelReason('');
      await load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Sales Invoices & Customer Receipts</h1>
        <p className="text-sm text-slate-500">
          Automatically posts AR, Sales Revenue, Output Tax, COGS, and Cash/Bank settlements to the GL
        </p>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {can('ERP_TX_MANAGE') && (
        <form
          onSubmit={createInvoice}
          className="rounded-xl bg-white border border-slate-200 p-5 grid grid-cols-1 md:grid-cols-4 gap-4"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Invoice #</label>
            <input
              required
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Customer</label>
            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {customers.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Inventory Item</label>
            <select
              value={itemId}
              onChange={(e) => {
                setItemId(e.target.value);
                const found = items.find((i) => i._id === e.target.value);
                if (found) setUnitPrice((found.unitPriceMinor / 100).toFixed(2));
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Service (No Inventory)</option>
              {items.map((i) => (
                <option key={i._id} value={i._id}>
                  {i.name} (Stock: {i.quantityOnHand})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Qty</label>
              <input
                type="number"
                min={1}
                value={qty}
                onChange={(e) => setQty(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Price</label>
              <input
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Tax %</label>
              <input
                type="number"
                min={0}
                value={taxRate}
                onChange={(e) => setTaxRate(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Invoice Date</label>
            <input
              type="date"
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Due Date</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="md:col-span-2 flex items-end justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" /> Post Credit Sale
            </button>
          </div>
        </form>
      )}

      <div className="rounded-xl bg-white border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3 text-left">Invoice #</th>
              <th className="px-4 py-3 text-left">Customer</th>
              <th className="px-4 py-3 text-left">Date</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3 text-right">Paid</th>
              <th className="px-4 py-3 text-left">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {invoices.map((inv) => (
              <tr key={inv._id}>
                <td className="px-4 py-2.5 font-mono font-medium">{inv.invoiceNumber}</td>
                <td className="px-4 py-2.5">{inv.customerName}</td>
                <td className="px-4 py-2.5">{formatDate(inv.invoiceDate)}</td>
                <td className="px-4 py-2.5 text-right font-mono">{formatMoney(inv.totalMinor, cur)}</td>
                <td className="px-4 py-2.5 text-right font-mono">{formatMoney(inv.paidMinor, cur)}</td>
                <td className="px-4 py-2.5">
                  <StatusBadge status={inv.status} />
                </td>
                <td className="px-4 py-2.5 text-right space-x-2">
                  {['POSTED', 'PARTIALLY_PAID'].includes(inv.status) && can('ERP_TX_MANAGE') && (
                    <button
                      type="button"
                      onClick={() => receivePayment(inv)}
                      className="text-xs font-medium text-emerald-700 hover:underline"
                    >
                      Receive Payment
                    </button>
                  )}
                  {inv.status === 'POSTED' && inv.paidMinor === 0 && can('ERP_TX_MANAGE') && (
                    <button
                      type="button"
                      onClick={() => {
                        setCancelTarget(inv);
                        setCancelReason('');
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 hover:underline"
                    >
                      <XCircle className="h-3 w-3" /> Cancel
                    </button>
                  )}
                  {inv.status === 'POSTED' && inv.paidMinor === 0 && can('ERP_TX_MANAGE') && (
                    <button
                      type="button"
                      onClick={() => handleReturn(inv)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-purple-700 hover:underline"
                    >
                      <RotateCcw className="h-3 w-3" /> Return
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel sales invoice"
        message={
          cancelTarget
            ? `Cancel ${cancelTarget.invoiceNumber}? This reverses the posted journal and restores inventory. Paid invoices cannot be cancelled.`
            : ''
        }
        confirmLabel="Cancel Invoice"
        danger
        onCancel={() => {
          setCancelTarget(null);
          setCancelReason('');
        }}
        onConfirm={cancelInvoice}
      >
        <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="cancel-reason">
          Cancellation reason
        </label>
        <input
          id="cancel-reason"
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
          placeholder="Enter a reason"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </ConfirmDialog>
    </div>
  );
};

