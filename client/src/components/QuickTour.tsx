import React, { useEffect, useLayoutEffect, useState } from 'react';
import { BookOpen, X } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface TourStep {
  target: string;
  title: string;
  description: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    target: '[data-tour="sidebar"]',
    title: 'Navigate your workspace',
    description:
      'Use the left sidebar to open accounting, ERP operations, notifications, and settings.',
  },
  {
    target: '[data-tour="overview"]',
    title: 'Start with the overview',
    description:
      'The Accounting Overview shows balances, ledger queues, integrity checks, and recent journals.',
  },
  {
    target: '[data-tour="modules"]',
    title: 'Explore accounting modules',
    description:
      'Open Chart of Accounts, Journals, Reports, Reconciliation, and the other modules from this group.',
  },
  {
    target: '[data-tour="search"]',
    title: 'Search the menu',
    description:
      'Type in Search menu at the top of the sidebar to find a page by name or its group (for example "ledger" or "inventory"). Enter opens the first page found. Escape clears the search. Ctrl K (or Cmd K on a Mac) puts the cursor there from anywhere.',
  },
  {
    target: '[data-tour="how-to-use"]',
    title: 'Read or replay guidance',
    description:
      'Open this button for the full written guide, or replay this spotlight tour whenever you need.',
  },
  {
    target: '[data-tour="language"]',
    title: 'Switch language',
    description:
      'Choose EN or AR to switch the interface language and page direction.',
  },
  {
    target: '[data-tour="theme"]',
    title: 'Change appearance',
    description:
      'Use Light or Dark to change the interface theme. Your last-used theme is remembered.',
  },
  {
    target: '[data-tour="profile"]',
    title: 'Customize your account',
    description:
      'Open the profile card to manage account details, appearance, branding, and dashboard preferences.',
  },
];

const AR_TOUR_STEPS: TourStep[] = [
  {
    target: '[data-tour="sidebar"]',
    title: 'انتقل عبر مساحة العمل',
    description: 'استخدم الشريط الجانبي الأيسر لفتح المحاسبة وعمليات النظام والإشعارات والإعدادات.',
  },
  {
    target: '[data-tour="overview"]',
    title: 'ابدأ بالنظرة العامة',
    description: 'تعرض النظرة العامة المحاسبية الأرصدة وقوائم العمل وفحوصات سلامة الدفاتر وأحدث القيود.',
  },
  {
    target: '[data-tour="modules"]',
    title: 'استكشف وحدات المحاسبة',
    description: 'افتح دليل الحسابات والقيود والتقارير والمطابقة وبقية الوحدات من هذه المجموعة.',
  },
  {
    target: '[data-tour="search"]',
    title: 'ابحث في القائمة',
    description: 'اكتب في خانة بحث في القائمة للعثور على صفحة باسمها أو مجموعتها. Enter يفتح النتيجة الأولى، وEscape يمسح البحث، وCtrl K أو Cmd K ينقل المؤشر إلى البحث من أي مكان.',
  },
  {
    target: '[data-tour="how-to-use"]',
    title: 'اقرأ الدليل أو أعد العرض',
    description: 'افتح هذا الزر للدليل المكتوب الكامل، أو شغّل هذه الجولة التفاعلية مرة أخرى عند الحاجة.',
  },
  {
    target: '[data-tour="language"]',
    title: 'تغيير اللغة',
    description: 'اختر EN أو AR لتبديل لغة الواجهة واتجاه الصفحة.',
  },
  {
    target: '[data-tour="theme"]',
    title: 'تغيير المظهر',
    description: 'اختر فاتح أو داكن لتغيير مظهر الواجهة. يتم تذكر آخر وضع استخدمته.',
  },
  {
    target: '[data-tour="profile"]',
    title: 'خصص حسابك',
    description: 'افتح بطاقة الملف الشخصي لإدارة بيانات الحساب والمظهر والعلامة التجارية وتفضيلات لوحة المعلومات.',
  },
];

export const QuickTour: React.FC<{
  open: boolean;
  onClose: () => void;
  onOpenWrittenGuide: () => void;
}> = ({ open, onClose, onOpenWrittenGuide }) => {
  const { language } = useTheme();
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const steps = language === 'ar' ? AR_TOUR_STEPS : TOUR_STEPS;

  useEffect(() => {
    if (open) setStepIndex(0);
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const step = steps[stepIndex];
      const element = document.querySelector(step.target) as HTMLElement | null;
      if (element) {
        element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        setRect(element.getBoundingClientRect());
      } else {
        setRect(null);
      }
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, stepIndex, steps]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight') {
        setStepIndex((index) => Math.min(steps.length - 1, index + 1));
      }
      if (event.key === 'ArrowLeft') {
        setStepIndex((index) => Math.max(0, index - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, steps.length]);

  if (!open) return null;

  const step = steps[stepIndex];
  const spotlight = rect
    ? {
        left: Math.max(8, rect.left - 6),
        top: Math.max(8, rect.top - 6),
        width: rect.width + 12,
        height: rect.height + 12,
      }
    : null;

  const popoverWidth = Math.min(380, window.innerWidth - 32);
  const popoverMaxHeight = 300;
  let popoverLeft = 20;
  let popoverTop = 140;
  if (window.innerWidth < 768) {
    popoverLeft = 16;
    popoverTop = Math.max(16, window.innerHeight - Math.min(popoverMaxHeight, window.innerHeight - 32) - 16);
  } else if (spotlight) {
    const fitsRight = window.innerWidth >= 768
      && spotlight.left + spotlight.width + popoverWidth + 24 < window.innerWidth;
    const fitsLeft = window.innerWidth >= 768
      && spotlight.left - popoverWidth - 18 >= 16;
    popoverLeft = fitsRight
      ? spotlight.left + spotlight.width + 18
      : fitsLeft
        ? spotlight.left - popoverWidth - 18
        : 16;
    popoverLeft = Math.max(16, Math.min(window.innerWidth - popoverWidth - 16, popoverLeft));
    popoverTop =
      spotlight.top + 40 + popoverMaxHeight < window.innerHeight
        ? spotlight.top + 40
        : Math.max(16, window.innerHeight - popoverMaxHeight - 16);
  }

  return (
    <div className="quick-tour-overlay fixed inset-0 z-[70]" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-slate-950/35 quick-tour-backdrop" />
      {spotlight && (
        <div
          className="quick-tour-spotlight absolute rounded-xl border-2 border-indigo-500 bg-transparent shadow-[0_0_0_9999px_rgba(15,23,42,0.38)]"
          style={spotlight}
        />
      )}
      <div
        key={`${language}-${stepIndex}`}
        className="quick-tour-popover absolute max-h-[70vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xl"
        style={{ left: popoverLeft, top: popoverTop, width: popoverWidth }}
      >
        <div className="mb-3 flex items-center justify-between gap-4">
          <span className="text-xs text-slate-500">
            {language === 'ar' ? 'اكتشف طريقة استخدام النظام' : 'Find your way around'}{' '}
            <span className="font-semibold">
              {language === 'ar'
                ? `الخطوة ${stepIndex + 1} من ${steps.length}`
                : `Step ${stepIndex + 1} of ${steps.length}`}
            </span>
          </span>
          <button type="button" onClick={onClose} aria-label="Close tour" className="text-slate-500 hover:text-slate-900">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-slate-200">
          <div
            className="quick-tour-progress h-full rounded-full bg-indigo-500 transition-all"
            style={{ width: `${((stepIndex + 1) / steps.length) * 100}%` }}
          />
        </div>
        <h2 className="text-lg sm:text-xl font-bold text-slate-950">{step.title}</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">{step.description}</p>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenWrittenGuide();
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <BookOpen className="h-4 w-4" />
            {language === 'ar' ? 'الدليل المكتوب' : 'Written guide'}
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={stepIndex === 0}
              onClick={() => setStepIndex((index) => Math.max(0, index - 1))}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {language === 'ar' ? 'السابق' : 'Previous'}
            </button>
            {stepIndex < steps.length - 1 ? (
              <button
                type="button"
                onClick={() => setStepIndex((index) => Math.min(steps.length - 1, index + 1))}
                className="rounded-lg bg-slate-950 px-4 py-2 text-xs font-semibold text-white"
              >
                {language === 'ar' ? 'التالي' : 'Next'}
              </button>
            ) : (
              <button type="button" onClick={onClose} className="rounded-lg bg-slate-950 px-4 py-2 text-xs font-semibold text-white">
                {language === 'ar' ? 'إنهاء' : 'Done'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
