import React from 'react';

const STYLES: Record<string, string> = {
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-200',
  PENDING_APPROVAL: 'bg-amber-50 text-amber-800 border-amber-200',
  APPROVED: 'bg-sky-50 text-sky-800 border-sky-200',
  POSTED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  PAID: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  PARTIALLY_PAID: 'bg-amber-50 text-amber-800 border-amber-200',
  REJECTED: 'bg-rose-50 text-rose-800 border-rose-200',
  REVERSED: 'bg-purple-50 text-purple-800 border-purple-200',
  RETURNED: 'bg-purple-50 text-purple-800 border-purple-200',
  OPEN: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  UPCOMING: 'bg-slate-100 text-slate-600 border-slate-200',
  CLOSED: 'bg-amber-50 text-amber-800 border-amber-200',
  LOCKED: 'bg-rose-50 text-rose-800 border-rose-200',
  RECONCILED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  MATCHED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  ADJUSTED: 'bg-sky-50 text-sky-800 border-sky-200',
  PARTIAL: 'bg-amber-50 text-amber-800 border-amber-200',
  UNMATCHED: 'bg-rose-50 text-rose-800 border-rose-200',
  COMPLETED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  VALIDATED: 'bg-sky-50 text-sky-800 border-sky-200',
  FAILED: 'bg-rose-50 text-rose-800 border-rose-200',
  IN_PROGRESS: 'bg-amber-50 text-amber-800 border-amber-200',
  IMPORTED: 'bg-slate-100 text-slate-700 border-slate-200',
};

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const cls = STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${cls}`}>
      {status.replace(/_/g, ' ')}
    </span>
  );
};

