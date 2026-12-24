import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { api, extractErrorMessage } from '../services/api';
import { formatDate, formatMoney, parseDecimalToMinor } from '../utils/money';

export const ExpensesAssetsPage: React.FC = () => {
  const { erpContext, can } = useAuth();
  const [expenses, setExpenses] = useState<any[]>([]);
  const [assets, setAssets] = useState<any[]>([]);
  const [error, setError] = useState('');

  const [voucherNumber, setVoucherNumber] = useState(`EXP-${Date.now().toString().slice(-5)}`);
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().slice(0, 10));
  const [payee, setPayee] = useState('City Power & Utilities');
  const [description, setDescription] = useState('Monthly office electricity bill');
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'BANK'>('BANK');
  const [amount, setAmount] = useState('350.00');

  const cur = erpContext?.company?.baseCurrency || 'USD';

  const load = async () => {
    setError('');
    try {
      const [expRes, assetRes] = await Promise.all([
        api.get('/erp/expenses'),
        api.get('/erp/assets'),
      ]);
      setExpenses(expRes.data.data);
      setAssets(assetRes.data.data);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const recordExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!erpContext?.branches?.[0]) return;
    setError('');
    try {
      await api.post('/erp/expenses', {
        branchId: erpContext.branches[0]._id,
        voucherNumber,
        expenseDate,
        payee,
        description,
        paymentMethod,
        amountMinor: parseDecimalToMinor(amount, 2),
      });
      setVoucherNumber(`EXP-${Date.now().toString().slice(-5)}`);
      await load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const runDepreciation = async (assetId: string) => {
    setError('');
    try {
      await api.post(`/erp/assets/${assetId}/depreciate`, {
        depreciationDate: new Date().toISOString().slice(0, 10),
      });
      await load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Expenses & Fixed Assets</h1>
        <p className="text-sm text-slate-500">
          Direct expense payments and monthly fixed-asset depreciation journals
        </p>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {can('ERP_TX_MANAGE') && (
        <form
          onSubmit={recordExpense}
          className="rounded-xl bg-white border border-slate-200 p-5 grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Voucher #</label>
            <input
              required
              value={voucherNumber}
              onChange={(e) => setVoucherNumber(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Payee</label>
            <input
              required
              value={payee}
              onChange={(e) => setPayee(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Date</label>
            <input
              type="date"
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
            <input
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Method</label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as 'CASH' | 'BANK')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="BANK">Bank</option>
              <option value="CASH">Cash</option>
            </select>
          </div>
          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Amount</label>
              <input
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" /> Post Expense
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b text-xs font-bold uppercase text-slate-600">
            Expense Vouchers
          </div>
          <table className="w-full text-sm">
            <thead className="border-b text-xs text-slate-500">
              <tr>
                <th className="px-3 py-2 text-left">Voucher</th>
                <th className="px-3 py-2 text-left">Payee</th>
                <th className="px-3 py-2 text-left">Date</th>
                <th className="px-3 py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {expenses.map((e) => (
                <tr key={e._id}>
                  <td className="px-3 py-2 font-mono">{e.voucherNumber}</td>
                  <td className="px-3 py-2">{e.payee}</td>
                  <td className="px-3 py-2">{formatDate(e.expenseDate)}</td>
                  <td className="px-3 py-2 text-right font-mono">{formatMoney(e.amountMinor, cur)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b text-xs font-bold uppercase text-slate-600">
            Fixed Assets & Depreciation
          </div>
          <table className="w-full text-sm">
            <thead className="border-b text-xs text-slate-500">
              <tr>
                <th className="px-3 py-2 text-left">Asset</th>
                <th className="px-3 py-2 text-right">Cost</th>
                <th className="px-3 py-2 text-right">Accum Dep</th>
                <th className="px-3 py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {assets.map((a) => (
                <tr key={a._id}>
                  <td className="px-3 py-2">
                    <div className="font-semibold">{a.name}</div>
                    <div className="text-xs font-mono text-slate-500">{a.assetCode}</div>
                  </td>
                  <td className="px-3 py-2 text-right font-mono">{formatMoney(a.costMinor, cur)}</td>
                  <td className="px-3 py-2 text-right font-mono">
                    {formatMoney(a.accumulatedDepreciationMinor, cur)}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {can('ERP_TX_MANAGE') && (
                      <button
                        type="button"
                        onClick={() => runDepreciation(a._id)}
                        className="text-xs font-medium text-indigo-600 hover:underline"
                      >
                        Run Monthly Dep
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

