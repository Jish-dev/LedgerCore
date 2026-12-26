import React, { useState } from 'react';
import { Palette, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { CHART_PALETTES, DEFAULT_CHART_PREFS, useTheme } from '../context/ThemeContext';
import { ChartPreferences } from '../types';
import { ArcGaugeChart, ChartInsightBar, SmoothWaveChart, VerticalBarChart } from './Charts';
import { useAuth } from '../context/AuthContext';
import { api, extractErrorMessage } from '../services/api';

const SAMPLE_BARS = [
  { label: 'Mon', value: 42000 },
  { label: 'Tue', value: 68000 },
  { label: 'Wed', value: 94000 },
  { label: 'Thu', value: 57000 },
  { label: 'Fri', value: 49000 },
  { label: 'Sat', value: 82000 },
];

const SAMPLE_WAVE = [
  { label: 'Jan', value: 38000 },
  { label: 'Feb', value: 54000 },
  { label: 'Mar', value: 44000 },
  { label: 'Apr', value: 78000 },
  { label: 'May', value: 62000 },
  { label: 'Jun', value: 92000 },
];

export const ChartStylePreview: React.FC<{ currency?: string }> = ({ currency = 'USD' }) => {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Live Preview
        </span>
        <span className="text-[10px] font-medium text-slate-400">Sample figures</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-stretch">
        <div className="md:col-span-5 rounded-2xl bg-white border border-slate-200/80 p-3.5 flex flex-col justify-between">
          <div className="text-xs font-semibold text-slate-700 mb-1">Bar Style</div>
          <VerticalBarChart currency={currency} precision={2} height={130} data={SAMPLE_BARS} />
        </div>

        <div className="md:col-span-4 rounded-2xl bg-white border border-slate-200/80 p-3.5 flex flex-col justify-between">
          <div className="text-xs font-semibold text-slate-700 mb-1">Wave Curve</div>
          <SmoothWaveChart currency={currency} precision={2} height={125} data={SAMPLE_WAVE} />
        </div>

        <div className="md:col-span-3 rounded-2xl bg-white border border-slate-200/80 p-3.5 flex flex-col items-center justify-center">
          <ArcGaugeChart percent={74} valueLabel="+24%" subtitle="Net margin preview" size={160} />
        </div>
      </div>

      <ChartInsightBar>
        Preview updates instantly as you change palette, shape, gridlines, or labels.
      </ChartInsightBar>
    </div>
  );
};

export const ChartCustomizerControls: React.FC = () => {
  const { prefs, updatePrefs } = useTheme();
  const chart = prefs.chartStyle || DEFAULT_CHART_PREFS;

  const setChart = (patch: Partial<ChartPreferences>) => {
    updatePrefs({ chartStyle: { ...chart, ...patch } });
  };

  return (
    <div className="space-y-4">
      {/* Color Palette */}
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
          Color Palette
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {(Object.keys(CHART_PALETTES) as ChartPreferences['palette'][]).map((key) => {
            const p = CHART_PALETTES[key];
            const active = chart.palette === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setChart({ palette: key })}
                className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-medium transition ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span
                  className="h-4 w-4 rounded-full shrink-0 border border-white/40"
                  style={{
                    background: `linear-gradient(135deg, ${key === 'accent' ? prefs.accentColor : p.from}, ${p.to})`,
                  }}
                />
                <span className="truncate">{p.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bar Shape */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
            Bar Shape
          </div>
          <div className="flex rounded-xl bg-slate-100 p-1 gap-1">
            {([
              ['pill', 'Pill'],
              ['rounded', 'Soft'],
              ['sharp', 'Flat'],
            ] as const).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => setChart({ barStyle: val })}
                className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                  chart.barStyle === val
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {/* Line Curve */}
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
            Line Curve
          </div>
          <div className="flex rounded-xl bg-slate-100 p-1 gap-1">
            {([
              ['smooth', 'Wave'],
              ['straight', 'Linear'],
            ] as const).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => setChart({ lineStyle: val })}
                className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                  chart.lineStyle === val
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {/* Fill Style */}
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
            Fill Style
          </div>
          <div className="flex rounded-xl bg-slate-100 p-1 gap-1">
            {([
              ['gradient', 'Gradient'],
              ['solid', 'Solid'],
            ] as const).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => setChart({ fillStyle: val })}
                className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                  chart.fillStyle === val
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Toggles */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {([
          ['showGrid', 'Grid Lines'],
          ['showValues', 'Value Labels'],
          ['showInsights', 'Insight Footer'],
        ] as const).map(([key, label]) => {
          const on = chart[key];
          return (
            <button
              key={key}
              type="button"
              onClick={() => setChart({ [key]: !on })}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                on
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${on ? 'bg-emerald-400' : 'bg-slate-300'}`} />
              {label}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setChart(DEFAULT_CHART_PREFS)}
          className="ml-auto inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-50 transition"
        >
          <RotateCcw className="h-3 w-3" /> Reset
        </button>
      </div>
    </div>
  );
};

/**
 * Compact header button + slide-down popover panel for instant chart customization on any page.
 */
export const ChartCustomizerButton: React.FC = () => {
  const { prefs } = useTheme();
  const { setUserProfile } = useAuth();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');

  const saveChartStyle = async () => {
    setSaving(true);
    setSaveMessage('');
    try {
      const res = await api.put('/auth/profile', { preferences: prefs });
      setUserProfile(res.data.data);
      setSaveMessage('Saved');
    } catch (err) {
      setSaveMessage(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition shadow-sm ${
          open
            ? 'bg-slate-900 text-white border-slate-900'
            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
        }`}
      >
        <SlidersHorizontal className="h-3.5 w-3.5" />
        Chart Style
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-2 w-[340px] sm:w-[440px] max-w-[calc(100vw-2rem)] z-40 rounded-3xl bg-white border border-slate-200 shadow-2xl shadow-slate-900/15 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-xl bg-slate-100 flex items-center justify-center">
                  <Palette className="h-4 w-4 text-slate-700" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">Customize Charts</div>
                  <div className="text-[11px] text-slate-500">Changes apply & save live across all pages</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ChartCustomizerControls />
            <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
              <span className={`text-xs ${saveMessage === 'Saved' ? 'text-emerald-600' : 'text-rose-600'}`}>
                {saveMessage}
              </span>
              <button
                type="button"
                onClick={saveChartStyle}
                disabled={saving}
                className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save All Charts'}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
