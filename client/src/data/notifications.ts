export interface AppNotification {
  id: string;
  title: string;
  detail: string;
  time: string;
  category: 'Sales' | 'Purchases' | 'Accounting' | 'Data';
  path: string;
  tone: 'emerald' | 'indigo' | 'amber' | 'rose';
}

export const APP_NOTIFICATIONS: AppNotification[] = [];
