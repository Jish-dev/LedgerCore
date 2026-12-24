import React, { useMemo, useState } from 'react';
import { Bell, CheckCheck, CircleDollarSign, FileText, PackageCheck, ShoppingCart } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { APP_NOTIFICATIONS, AppNotification } from '../data/notifications';

const FILTERS = ['All', 'Sales', 'Purchases', 'Accounting', 'Data'] as const;

const categoryIcons = {
  Sales: CircleDollarSign,
  Purchases: ShoppingCart,
  Accounting: FileText,
  Data: PackageCheck,
};

const toneClasses: Record<AppNotification['tone'], string> = {
  emerald: 'bg-emerald-50 text-emerald-700',
  indigo: 'bg-indigo-50 text-indigo-700',
  amber: 'bg-amber-50 text-amber-700',
  rose: 'bg-rose-50 text-rose-700',
};

export const NotificationsPage: React.FC = () => {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');
  const [readIds, setReadIds] = useState<string[]>(
    () => JSON.parse(localStorage.getItem('erp_read_notifications') || '[]') as string[]
  );

  const visible = useMemo(
    () => APP_NOTIFICATIONS.filter((item) => filter === 'All' || item.category === filter),
    [filter]
  );

  const updateReadIds = (ids: string[]) => {
    setReadIds(ids);
    localStorage.setItem('erp_read_notifications', JSON.stringify(ids));
  };

  const openNotification = (item: AppNotification) => {
    updateReadIds(Array.from(new Set([...readIds, item.id])));
    navigate(item.path);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Notifications</h1>
          <p className="mt-1 text-sm text-slate-500">Recent updates and items that need attention.</p>
        </div>
        <button
          type="button"
          onClick={() => updateReadIds(APP_NOTIFICATIONS.map((item) => item.id))}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <CheckCheck className="h-4 w-4 text-indigo-600" /> Mark all read
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setFilter(item)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
              filter === item
                ? 'bg-indigo-600 text-white'
                : 'border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {visible.map((item) => {
          const Icon = categoryIcons[item.category];
          const isRead = readIds.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => openNotification(item)}
              className={`flex w-full items-center gap-4 border-b border-slate-100 px-5 py-4 text-left last:border-b-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800 ${
                isRead ? 'opacity-70' : ''
              }`}
            >
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${toneClasses[item.tone]}`}>
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{item.title}</p>
                  {!isRead && <span className="h-2 w-2 rounded-full bg-indigo-600" />}
                </div>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{item.detail}</p>
              </div>
              <span className="shrink-0 text-xs text-slate-400">{item.time}</span>
            </button>
          );
        })}
        {visible.length === 0 && (
          <div className="py-12 text-center text-sm text-slate-400">
            <Bell className="mx-auto mb-2 h-6 w-6" /> No notifications in this category.
          </div>
        )}
      </div>
    </div>
  );
};
