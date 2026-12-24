import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ChartPreferences, UserPreferences } from '../types';

export type ThemeMode = 'light' | 'dark';

export const CHART_PALETTES: Record<
  ChartPreferences['palette'],
  { label: string; from: string; to: string; series: string[]; soft: string }
> = {
  ocean: {
    label: 'Ocean Glow',
    from: '#4f7df3',
    to: '#7c5cfc',
    series: ['#4f7df3', '#7c5cfc', '#38bdf8', '#6366f1', '#818cf8', '#a78bfa'],
    soft: 'rgba(79, 125, 243, 0.16)',
  },
  emerald: {
    label: 'Mint Emerald',
    from: '#0ea5e9',
    to: '#10b981',
    series: ['#10b981', '#0ea5e9', '#14b8a6', '#34d399', '#059669', '#38bdf8'],
    soft: 'rgba(16, 185, 129, 0.16)',
  },
  sunset: {
    label: 'Warm Sunset',
    from: '#f59e0b',
    to: '#f43f5e',
    series: ['#f43f5e', '#f59e0b', '#fb7185', '#fb923c', '#e11d48', '#facc15'],
    soft: 'rgba(244, 63, 94, 0.16)',
  },
  violet: {
    label: 'Electric Violet',
    from: '#8b5cf6',
    to: '#ec4899',
    series: ['#8b5cf6', '#ec4899', '#a855f7', '#d946ef', '#6366f1', '#f472b6'],
    soft: 'rgba(139, 92, 246, 0.16)',
  },
  mono: {
    label: 'Minimal Ink',
    from: '#334155',
    to: '#0f172a',
    series: ['#0f172a', '#475569', '#64748b', '#334155', '#94a3b8', '#1e293b'],
    soft: 'rgba(15, 23, 42, 0.12)',
  },
  accent: {
    label: 'Match Accent',
    from: '#4f46e5',
    to: '#818cf8',
    series: ['#4f46e5', '#6366f1', '#818cf8', '#3b82f6', '#0ea5e9', '#a5b4fc'],
    soft: 'rgba(79, 70, 229, 0.15)',
  },
};

export const DEFAULT_CHART_PREFS: ChartPreferences = {
  palette: 'ocean',
  barStyle: 'pill',
  lineStyle: 'smooth',
  fillStyle: 'gradient',
  showGrid: false,
  showValues: true,
  showInsights: true,
};

export const PRESET_ACCENTS: Record<string, string> = {
  indigo: '#4f46e5',
  emerald: '#059669',
  violet: '#7c3aed',
  rose: '#e11d48',
  amber: '#d97706',
  cyan: '#0891b2',
};

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'light',
  accentColor: '#4f46e5',
  compactSidebar: false,
  sidebarStyle: 'match',
  density: 'comfortable',
  borderRadius: 'rounded',
  fontFamily: 'inter',
  cardStyle: 'bordered',
  brandTitle: 'LedgerCore ERP',
  brandSubtitle: 'Double-Entry Accounting',
  brandMark: 'LC',
  hiddenNavPaths: [],
  overviewWidgets: {
    showPrimaryKpis: true,
    showLiquidBalances: true,
    showStatusAndQueues: true,
    showIntegrity: true,
    showRecentJournals: true,
  },
  chartStyle: DEFAULT_CHART_PREFS,
  language: 'en',
};

function normalizeHex(input: string): string {
  const mapped = PRESET_ACCENTS[input] || input;
  if (/^#[0-9a-fA-F]{6}$/.test(mapped)) return mapped.toLowerCase();
  return '#4f46e5';
}

function adjustHex(hex: string, delta: number): string {
  const clean = normalizeHex(hex).slice(1);
  const clamp = (n: number) => Math.max(0, Math.min(255, n));
  const r = clamp(parseInt(clean.slice(0, 2), 16) + delta);
  const g = clamp(parseInt(clean.slice(2, 4), 16) + delta);
  const b = clamp(parseInt(clean.slice(4, 6), 16) + delta);
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = normalizeHex(hex).slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const STORAGE_KEY = 'erp_preferences_v2';

function loadInitialPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UserPreferences>;
      return {
        ...DEFAULT_PREFERENCES,
        ...parsed,
        accentColor: normalizeHex(parsed.accentColor || DEFAULT_PREFERENCES.accentColor),
        overviewWidgets: {
          ...DEFAULT_PREFERENCES.overviewWidgets,
          ...(parsed.overviewWidgets || {}),
        },
        chartStyle: {
          ...DEFAULT_CHART_PREFS,
          ...(parsed.chartStyle || {}),
        },
      };
    }
    const legacyTheme = localStorage.getItem('erp_theme');
    if (legacyTheme === 'dark' || legacyTheme === 'light') {
      return { ...DEFAULT_PREFERENCES, theme: legacyTheme };
    }
  } catch {
    // ignore storage parse error
  }
  return DEFAULT_PREFERENCES;
}

interface ThemeContextValue {
  prefs: UserPreferences;
  theme: ThemeMode;
  language: 'en' | 'ar';
  accentColor: string;
  compactSidebar: boolean;
  updatePrefs: (patch: Partial<UserPreferences>) => void;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  setLanguage: (lang: 'en' | 'ar') => void;
  setAccentColor: (color: string) => void;
  setCompactSidebar: (compact: boolean) => void;
  hydratePreferences: (serverPrefs?: Partial<UserPreferences>) => void;
  resetAppearance: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [prefs, setPrefs] = useState<UserPreferences>(loadInitialPreferences);

  useEffect(() => {
    const root = document.documentElement;
    if (prefs.theme === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }

    const hex = normalizeHex(prefs.accentColor);
    root.style.setProperty('--erp-accent', hex);
    root.style.setProperty('--erp-accent-hover', adjustHex(hex, -20));
    root.style.setProperty('--erp-accent-soft', hexToRgba(hex, 0.12));
    root.style.setProperty('--erp-accent-text', adjustHex(hex, -15));
    root.style.setProperty('--erp-accent-text-dark', adjustHex(hex, 65));

    const radiusMap = { sharp: '0.25rem', rounded: '0.75rem', pill: '1.15rem' };
    root.style.setProperty('--erp-radius', radiusMap[prefs.borderRadius] || '0.75rem');

    const fontMap = {
      inter: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      system: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    };
    root.style.setProperty('--erp-font', fontMap[prefs.fontFamily] || fontMap.inter);

    root.dataset.density = prefs.density;
    root.dataset.cardStyle = prefs.cardStyle;
    root.dataset.radius = prefs.borderRadius;
    const lang = prefs.language === 'ar' ? 'ar' : 'en';
    root.lang = lang;
    root.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = `${prefs.brandTitle || 'LedgerCore ERP'} — Enterprise Accounting`;

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
      localStorage.setItem('erp_theme', prefs.theme);
    } catch {
      // ignore storage errors
    }
  }, [prefs]);

  const updatePrefs = useCallback((patch: Partial<UserPreferences>) => {
    setPrefs((prev) => ({
      ...prev,
      ...patch,
      accentColor: patch.accentColor ? normalizeHex(patch.accentColor) : prev.accentColor,
      overviewWidgets: patch.overviewWidgets
        ? { ...prev.overviewWidgets, ...patch.overviewWidgets }
        : prev.overviewWidgets,
      chartStyle: patch.chartStyle
        ? { ...(prev.chartStyle || DEFAULT_CHART_PREFS), ...patch.chartStyle }
        : prev.chartStyle || DEFAULT_CHART_PREFS,
    }));
  }, []);

  const hydratePreferences = useCallback((serverPrefs?: Partial<UserPreferences>) => {
    if (!serverPrefs) return;
    setPrefs((prev) => ({
      ...prev,
      ...serverPrefs,
      theme: prev.theme,
      compactSidebar: prev.compactSidebar,
      accentColor: normalizeHex(serverPrefs.accentColor || prev.accentColor),
      overviewWidgets: {
        ...prev.overviewWidgets,
        ...(serverPrefs.overviewWidgets || {}),
      },
      chartStyle: {
        ...(prev.chartStyle || DEFAULT_CHART_PREFS),
        ...(serverPrefs.chartStyle || {}),
      },
    }));
  }, []);

  const setTheme = useCallback((mode: ThemeMode) => updatePrefs({ theme: mode }), [updatePrefs]);
  const setLanguage = useCallback((lang: 'en' | 'ar') => updatePrefs({ language: lang }), [updatePrefs]);
  const toggleTheme = useCallback(
    () => setPrefs((p) => ({ ...p, theme: p.theme === 'dark' ? 'light' : 'dark' })),
    []
  );
  const setAccentColor = useCallback(
    (color: string) => updatePrefs({ accentColor: color }),
    [updatePrefs]
  );
  const setCompactSidebar = useCallback(
    (compact: boolean) => updatePrefs({ compactSidebar: compact }),
    [updatePrefs]
  );
  const resetAppearance = useCallback(() => setPrefs(DEFAULT_PREFERENCES), []);

  return (
    <ThemeContext.Provider
      value={{
        prefs,
        theme: prefs.theme,
        language: prefs.language === 'ar' ? 'ar' : 'en',
        accentColor: prefs.accentColor,
        compactSidebar: prefs.compactSidebar,
        updatePrefs,
        setTheme,
        toggleTheme,
        setLanguage,
        setAccentColor,
        setCompactSidebar,
        hydratePreferences,
        resetAppearance,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
