import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { api, extractErrorMessage } from '../services/api';
import { formatDate, formatMoney, parseDecimalToMinor } from '../utils/money';

export const PurchasesPage: React.FC = () => {
  const { erpContext, can } = useAuth();
  const [bills, setBills] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [error, setError] = useState('');

  const [billNumber, setBillNumber] = useState(`BILL-${Date.now().toString().slice(-5)}`);
  const [supplierId, setSupplierId] = useState('');
  const [itemId, setItemId] = useState('');
  const [qty, setQty] = useState(5);
  const [unitCost, setUnitCost] = useState('800.00');
  const [taxRate, setTaxRate] = useState(10);
  const [billDate, setBillDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(
    new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  );

  const cur = erpContext?.company?.baseCurrency || 'USD';

  const load = async () => {
    setError('');
    try {
      const [billRes, supRes, itemRes] = await Promise.all([
        api.get('/erp/purchase-bills'),
        api.get('/erp/suppliers'),
        api.get('/erp/items'),
      ]);
      setBills(billRes.data.data.bills);
      setSuppliers(supRes.data.data);
      setItems(itemRes.data.data);
      if (supRes.data.data.length && !supplierId) setSupplierId(supRes.data.data[0]._id);
      if (itemRes.data.data.length && !itemId) setItemId(itemRes.data.data[0]._id);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!erpContext?.branches?.[0]) return;
    setError('');
    try {
      const selectedItem = items.find((i) => i._id === itemId);
      await api.post('/erp/purchase-bills', {
        branchId: erpContext.branches[0]._id,
        billNumber,
        supplierId,
        billDate,
        dueDate,
        lines: [
          {
            itemId: itemId || undefined,
            description: selectedItem ? selectedItem.name : 'Operating Supplies',
            qty: Number(qty),
            unitCostMinor: parseDecimalToMinor(unitCost, 2),
            taxRatePercent: Number(taxRate),
            postToInventory: Boolean(itemId),
          },
        ],
      });
      setBillNumber(`BILL-${Date.now().toString().slice(-5)}`);
      await load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const payBill = async (bill: any) => {
    if (!erpContext?.branches?.[0]) return;
    const remaining = bill.totalMinor - bill.paidMinor;
    const amtStr = window.prompt(
      `Pay supplier bill ${bill.billNumber} (remaining ${(remaining / 100).toFixed(2)}):`,
      (remaining / 100).toFixed(2)
    );
    if (!amtStr) return;
    setError('');
    try {
      await api.post(`/erp/purchase-bills/${bill._id}/payment`, {
        branchId: erpContext.branches[0]._id,
        paymentNumber: `PAY-${Date.now().toString().slice(-5)}`,
        paymentDate: new Date().toISOString().slice(0, 10),
        paymentMethod: 'BANK',
        amountMinor: parseDecimalToMinor(amtStr, 2),
      });
      await load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Purchase Bills & Supplier Payments</h1>
        <p className="text-sm text-slate-500">
          Posts Inventory/Expense, Recoverable Input Tax, Accounts Payable, and supplier disbursements
        </p>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {can('ERP_TX_MANAGE') && (
        <form
          onSubmit={createBill}
          className="rounded-xl bg-white border border-slate-200 p-5 grid grid-cols-1 md:grid-cols-4 gap-4"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Bill #</label>
            <input
              required
              value={billNumber}
              onChange={(e) => setBillNumber(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Supplier</label>
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {suppliers.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Item / Expense</label>
            <select
              value={itemId}
              onChange={(e) => setItemId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Operating Expense (Non-Inventory)</option>
              {items.map((i) => (
                <option key={i._id} value={i._id}>
                  {i.name}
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
              <label className="block text-xs font-semibold text-slate-600 mb-1">Cost</label>
              <input
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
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
            <label className="block text-xs font-semibold text-slate-600 mb-1">Bill Date</label>
            <input
              type="date"
              value={billDate}
              onChange={(e) => setBillDate(e.target.value)}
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
              <Plus className="h-4 w-4" /> Post Purchase Bill
            </button>
          </div>
        </form>
      )}

      <div className="rounded-xl bg-white border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3 text-left">Bill #</th>
              <th className="px-4 py-3 text-left">Supplier</th>
              <th className="px-4 py-3 text-left">Date</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3 text-right">Paid</th>
              <th className="px-4 py-3 text-left">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {bills.map((b) => (
              <tr key={b._id}>
                <td className="px-4 py-2.5 font-mono font-medium">{b.billNumber}</td>
                <td className="px-4 py-2.5">{b.supplierName}</td>
                <td className="px-4 py-2.5">{formatDate(b.billDate)}</td>
                <td className="px-4 py-2.5 text-right font-mono">{formatMoney(b.totalMinor, cur)}</td>
                <td className="px-4 py-2.5 text-right font-mono">{formatMoney(b.paidMinor, cur)}</td>
                <td className="px-4 py-2.5">
                  <StatusBadge status={b.status} />
                </td>
                <td className="px-4 py-2.5 text-right">
                  {['POSTED', 'PARTIALLY_PAID'].includes(b.status) && can('ERP_TX_MANAGE') && (
                    <button
                      type="button"
                      onClick={() => payBill(b)}
                      className="text-xs font-medium text-indigo-600 hover:underline"
                    >
                      Pay Supplier
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

