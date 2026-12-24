import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowRightLeft,
  BarChart3,
  BookOpen,
  CalendarRange,
  CheckCircle2,
  FilePlus2,
  FolderTree,
  HelpCircle,
  Keyboard,
  LayoutDashboard,
  Receipt,
  Scale,
  Search,
  Settings,
  ShoppingCart,
  SlidersHorizontal,
  Wallet,
  X,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

type GuideCategory = 'all' | 'quickstart' | 'accounting' | 'operations' | 'tips';

interface GuideItem {
  id: string;
  category: Exclude<GuideCategory, 'all'>;
  title: string;
  route?: string;
  icon: React.ComponentType<{ className?: string }>;
  summary: string;
  steps: string[];
  tip?: string;
}

const GUIDE_ITEMS: GuideItem[] = [
  // Quick Start
  {
    id: 'qs-workflow',
    category: 'quickstart',
    title: 'Recommended 5-step setup & daily workflow',
    icon: CheckCircle2,
    summary:
      'Follow this order when starting fresh with LedgerCore ERP so your double-entry books stay balanced from day one.',
    steps: [
      'Initialize your Accounting Book (base currency, fiscal year start, accounting method, and journal prefix).',
      'Review the Chart of Accounts and add any custom asset, liability, equity, revenue, or expense accounts.',
      'Optional: Use Cutover to enter opening balances if you are migrating from another system.',
      'Record daily activity in Sales & Receipts, Purchases & Bills, Expenses & Assets, or Manual Journals.',
      'Reconcile bank/cash entries, verify Trial Balance & P&L in Financial Reports, and close completed Periods.',
    ],
  },

  // Accounting Modules
  {
    id: 'acc-overview',
    category: 'accounting',
    title: 'Accounting Overview',
    route: '/accounting/overview',
    icon: LayoutDashboard,
    summary:
      'Live snapshot of your financial position, liquid balances, workflow queues, and ledger integrity checks.',
    steps: [
      'Filter figures by quick period (Today, This week, This month, Last 30 days, This quarter) or pick custom dates and branch.',
      'Use the tabs in Your Ledger (Position, Liquid, P&L, Queues) to switch views across Assets, Liabilities, Equity, Cash, and Journals.',
      'Check Accounting Integrity Checks to verify Trial Balance (Dr = Cr) and Balance Sheet equation (A = L + E).',
      'Use the Chart Customizer button to show/hide sections or change chart colors and styles.',
    ],
  },
  {
    id: 'acc-coa',
    category: 'accounting',
    title: 'Chart of Accounts',
    route: '/accounting/coa',
    icon: FolderTree,
    summary:
      'Master list of all general ledger accounts organized by type (Assets, Liabilities, Equity, Revenue, Expenses).',
    steps: [
      'Browse or search accounts by code, name, or account type.',
      'Create new accounts with a unique code, clear name, and parent group where needed.',
      'Use consistent numbering (e.g., 1000s Assets, 2000s Liabilities, 3000s Equity, 4000s Revenue, 5000s Expenses).',
    ],
    tip: 'Accounts with posted journals should be kept active or archived instead of deleted so history remains intact.',
  },
  {
    id: 'acc-journals',
    category: 'accounting',
    title: 'Journals',
    route: '/accounting/journals',
    icon: BookOpen,
    summary:
      'Complete register of every auto-generated and manual double-entry journal across all modules.',
    steps: [
      'Filter journals by status (DRAFT, PENDING_APPROVAL, POSTED), date, or source module.',
      'Open any journal to inspect debit/credit lines, narration, branch, and audit details.',
      'Submit draft entries for approval or post approved entries to update balances immediately.',
    ],
  },
  {
    id: 'acc-manual-journals',
    category: 'accounting',
    title: 'Manual Journals',
    route: '/accounting/manual-journals',
    icon: FilePlus2,
    summary:
      'Post adjustments, accruals, depreciation, owner equity movements, or corrections directly to the ledger.',
    steps: [
      'Enter the journal date, branch, and clear description/narration.',
      'Add at least two lines with accounts, debit amounts, and credit amounts.',
      'Confirm total Debits equal total Credits before saving as draft or posting.',
    ],
    tip: 'Use Manual Journals for adjusting entries rather than editing posted ERP source documents.',
  },
  {
    id: 'acc-periods',
    category: 'accounting',
    title: 'Periods',
    route: '/accounting/periods',
    icon: CalendarRange,
    summary:
      'Manage monthly/fiscal accounting periods to control when entries can be posted or locked.',
    steps: [
      'Review which period is currently Open and which prior periods are Closed.',
      'Before closing a period, post pending drafts and complete bank reconciliation.',
      'Close finished periods to prevent accidental back-dated edits to finalized reports.',
    ],
  },
  {
    id: 'acc-reports',
    category: 'accounting',
    title: 'Financial Reports',
    route: '/accounting/reports',
    icon: BarChart3,
    summary:
      'Generate Trial Balance, Profit & Loss (Income Statement), Balance Sheet, and ledger summaries.',
    steps: [
      'Select the report type, date range, and optional branch filter.',
      'Verify that Trial Balance total Debits match total Credits.',
      'Export or print reports for management review, audits, or tax filing.',
    ],
  },
  {
    id: 'acc-reconciliation',
    category: 'accounting',
    title: 'Reconciliation',
    route: '/accounting/reconciliation',
    icon: Scale,
    summary:
      'Match recorded bank and cash transactions against your actual bank statements to catch omissions or duplicates.',
    steps: [
      'Select the bank or cash account and review unreconciled transactions.',
      'Match each ledger line with the corresponding statement line.',
      'Resolve any differences by posting missing fees, interest, or adjustments via Manual Journals.',
    ],
  },
  {
    id: 'acc-settings',
    category: 'accounting',
    title: 'Book Settings',
    route: '/accounting/settings',
    icon: Settings,
    summary:
      'Configure your primary accounting book name, base currency, accounting method (Accrual/Cash), and default account mappings.',
    steps: [
      'Verify the accounting method (Accrual vs. Cash) and fiscal year start month.',
      'Review default posting accounts for AR, AP, Cash, Bank, Revenue, Tax, and Expenses.',
      'Keep journal numbering prefixes clear so entries are easy to trace.',
    ],
  },
  {
    id: 'acc-cutover',
    category: 'accounting',
    title: 'Cutover',
    route: '/accounting/cutover',
    icon: ArrowRightLeft,
    summary:
      'One-time migration tool to bring opening balances from a previous accounting system into LedgerCore.',
    steps: [
      'Prepare a balanced Trial Balance as of your go-live cutover date.',
      'Enter opening Debit and Credit balances for each account.',
      'Verify the difference is zero before finalizing cutover.',
    ],
  },

  // ERP Operations
  {
    id: 'ops-sales',
    category: 'operations',
    title: 'Sales & Receipts',
    route: '/erp/sales',
    icon: Receipt,
    summary:
      'Create customer sales invoices and record incoming payments (Cash, Bank, or Transfer).',
    steps: [
      'Create a new sale with customer details, line items, branch, and date.',
      'Posting a sale automatically creates the double-entry journal (Dr AR / Cash, Cr Revenue & Tax).',
      'Record receipts against open invoices to reduce Accounts Receivable and increase Cash/Bank.',
    ],
  },
  {
    id: 'ops-purchases',
    category: 'operations',
    title: 'Purchases & Bills',
    route: '/erp/purchases',
    icon: ShoppingCart,
    summary:
      'Record supplier bills, inventory/service purchases, and outgoing vendor payments.',
    steps: [
      'Enter vendor details, invoice reference, line items, and due date.',
      'Posting a bill automatically updates Expenses/Inventory and Accounts Payable.',
      'Record payments to settle open supplier bills and track Cash/Bank outflows.',
    ],
  },
  {
    id: 'ops-expenses',
    category: 'operations',
    title: 'Expenses & Assets',
    route: '/erp/expenses',
    icon: Wallet,
    summary:
      'Log operating expenses (rent, utilities, salaries, travel) and fixed asset purchases.',
    steps: [
      'Choose whether the entry is a day-to-day expense or a capital asset purchase.',
      'Pick the matching expense/asset account, payment method, branch, and date.',
      'Post the entry so P&L, Balance Sheet, and cash balances update immediately.',
    ],
  },

  // Preferences & Shortcuts
  {
    id: 'tip-settings',
    category: 'tips',
    title: 'Settings & Appearance',
    route: '/settings',
    icon: SlidersHorizontal,
    summary:
      'Customize Light/Dark mode, English or Arabic (RTL), sidebar layout, brand mark, accent color, and visible menu items.',
    steps: [
      'Switch language (EN / عربي) and theme (Light / Dark) directly from the top header bar.',
      'Open Settings to adjust UI density, corner radius, card style, accent color, and brand title.',
      'Hide unused menu items to keep navigation focused for your team.',
    ],
  },
  {
    id: 'tip-shortcuts',
    category: 'tips',
    title: 'Keyboard Shortcuts & Search',
    icon: Keyboard,
    summary:         'Move through LedgerCore ERP faster with built-in shortcuts.',
    steps: [
      'Press Ctrl + K (or Cmd + K on Mac) anytime to jump straight to the sidebar menu search.',
      'Press Esc to clear the menu search or close dialogs like this How to Use guide.',
      'Click the company user card at the bottom-left of the sidebar for quick profile and appearance settings.',
    ],
  },
];

const CATEGORIES: Array<{ id: GuideCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'quickstart', label: 'Quick Start' },
  { id: 'accounting', label: 'Accounting' },
  { id: 'operations', label: 'ERP Operations' },
  { id: 'tips', label: 'Settings & Tips' },
];

export const HowToUseModal: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const { language } = useTheme();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<GuideCategory>('all');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    setActiveIndex(0);
  }, [open, query, category]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GUIDE_ITEMS.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.steps.some((s) => s.toLowerCase().includes(q)) ||
        (item.tip && item.tip.toLowerCase().includes(q))
      );
    });
  }, [query, category]);

  useEffect(() => {
    if (!open || filtered.length === 0) return;
    window.requestAnimationFrame(() => {
      document
        .querySelector(`[data-guide-index="${activeIndex}"]`)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
  }, [activeIndex, open, filtered.length]);

  if (!open) return null;

  const handleOpenRoute = (route: string) => {
    onClose();
    navigate(route);
  };

  return (
    <div
      className="guide-modal-backdrop fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4 bg-slate-900/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-to-use-title"
      onClick={onClose}
    >
      <div
        className="guide-modal-panel w-full max-w-4xl max-h-[92vh] sm:max-h-[86vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <HelpCircle className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="how-to-use-title"
                className="text-base sm:text-lg font-bold text-slate-900 truncate"
              >
                {language === 'ar' ? 'طريقة استخدام LedgerCore ERP' : 'How to use LedgerCore ERP'}
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {language === 'ar'
                  ? 'دليل كامل لكل وحدة وتسلسل عمل واختصار في LedgerCore'
                  : 'Complete guide for every module, workflow, and shortcut in LedgerCore'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search & Category Filters */}
        <div className="px-4 sm:px-6 py-3 border-b border-slate-100 bg-slate-50/70 space-y-3 shrink-0">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                language === 'ar'
                  ? 'ابحث في الأدلة (مثل القيود والتقارير والمطابقة والمبيعات والاختصارات)...'
                  : 'Search guides (e.g. journals, reports, reconciliation, sales, shortcut)...'
              }
              className="w-full h-9 ps-9 pe-9 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute end-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label={language === 'ar' ? 'مسح البحث' : 'Clear search'}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                  category === cat.id
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {language === 'ar'
                  ? {
                      all: 'الكل',
                      quickstart: 'البدء السريع',
                      accounting: 'المحاسبة',
                      operations: 'عمليات النظام',
                      tips: 'الإعدادات والنصائح',
                    }[cat.id]
                  : cat.label}
              </button>
            ))}
            <span className="ms-auto text-[11px] font-medium text-slate-400 tabular-nums">
              {filtered.length}{' '}
              {language === 'ar'
                ? filtered.length === 1
                  ? 'دليل'
                  : 'أدلة'
                : filtered.length === 1
                  ? 'guide'
                  : 'guides'}
            </span>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-4">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              {language === 'ar'
                ? `لا توجد أدلة تطابق "${query}". جرّب كلمة أخرى أو انتقل إلى `
                : `No guides match "${query}". Try another keyword or switch to `}
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setCategory('all');
                }}
                className="font-semibold text-indigo-600 hover:underline"
              >
                {language === 'ar' ? 'الكل' : 'All'}
              </button>
              .
            </div>
          ) : (
            filtered.map((item, index) => {
              const Icon = item.icon;
              const active = index === activeIndex;
              return (
                <article
                  key={item.id}
                  data-guide-index={index}
                  onClick={() => setActiveIndex(index)}
                  className={`guide-card cursor-pointer rounded-xl border p-4 sm:p-5 transition ${
                    active
                      ? 'border-indigo-500 bg-indigo-50/40 ring-2 ring-indigo-500/30 shadow-md'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="h-8 w-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 mt-0.5">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                        <p className="mt-0.5 text-xs text-slate-500 leading-relaxed">
                          {item.summary}
                        </p>
                      </div>
                    </div>

                    {item.route && (
                      <button
                        type="button"
                        onClick={() => handleOpenRoute(item.route!)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:text-indigo-700 transition shrink-0"
                      >
                        {language === 'ar' ? 'فتح' : 'Open'}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <ol className="mt-3.5 ms-11 space-y-1.5 list-decimal list-outside text-xs text-slate-700 leading-relaxed">
                    {item.steps.map((step, idx) => (
                      <li key={idx} className="ps-1">
                        {step}
                      </li>
                    ))}
                  </ol>

                  {item.tip && (
                    <div className="mt-3 ms-11 rounded-lg bg-amber-50 border border-amber-200/80 px-3 py-2 text-[11px] text-amber-800">
                      <strong className="font-semibold">{language === 'ar' ? 'نصيحة:' : 'Tip:'}</strong>{' '}
                      {item.tip}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3 text-xs text-slate-500 shrink-0">
          <span className="hidden sm:inline">
            {language === 'ar'
              ? `القسم ${filtered.length > 0 ? activeIndex + 1 : 0} من ${filtered.length}`
              : `Section ${filtered.length > 0 ? activeIndex + 1 : 0} of ${filtered.length}`}
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              disabled={activeIndex === 0 || filtered.length === 0}
              onClick={() => setActiveIndex((index) => Math.max(0, index - 1))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {language === 'ar' ? 'السابق' : 'Previous'}
            </button>
            {activeIndex < filtered.length - 1 ? (
              <button
                type="button"
                onClick={() => setActiveIndex((index) => Math.min(filtered.length - 1, index + 1))}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                {language === 'ar' ? 'التالي' : 'Next'} <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-slate-900 hover:bg-slate-800 px-4 py-1.5 text-xs font-semibold text-white"
              >
                {language === 'ar' ? 'إنهاء' : 'Done'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
