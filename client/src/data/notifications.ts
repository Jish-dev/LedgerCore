export interface AppNotification {
  id: string;
  title: string;
  detail: string;
  time: string;
  category: 'Sales' | 'Purchases' | 'Accounting' | 'Data';
  path: string;
  tone: 'emerald' | 'indigo' | 'amber' | 'rose';
}

export const APP_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'invoice-partial',
    title: 'Invoice partially paid',
    detail: 'INV-2026-002 from Horizon Logistics LLC has an outstanding balance.',
    time: '2 min ago',
    category: 'Sales',
    path: '/erp/sales',
    tone: 'emerald',
  },
  {
    id: 'purchase-review',
    title: 'Purchase bill recorded',
    detail: 'BILL-2026-001 is ready for review and accounting follow-up.',
    time: '18 min ago',
    category: 'Purchases',
    path: '/erp/purchases',
    tone: 'indigo',
  },
  {
    id: 'journal-posted',
    title: 'Demo journal posted',
    detail: 'JRN-2026-001, JRN-2026-002, and JRN-2026-003 are balanced.',
    time: '35 min ago',
    category: 'Accounting',
    path: '/accounting/journals',
    tone: 'amber',
  },
  {
    id: 'demo-data',
    title: 'Demo data available',
    detail: 'Sales, purchases, expenses, inventory, and assets are ready.',
    time: '1 hour ago',
    category: 'Data',
    path: '/accounting/overview',
    tone: 'rose',
  },
];
