import React, { useId, useMemo, useState } from 'react';
import { Flame, Zap } from 'lucide-react';
import { CHART_PALETTES, DEFAULT_CHART_PREFS, useTheme } from '../context/ThemeContext';
import { ChartPreferences } from '../types';
import { formatMoney } from '../utils/money';

export interface BarDatum {
  label: string;
  value: number;
  color?: string;
  sublabel?: string;
}

export interface DonutDatum {
  label: string;
  value: number;
  color?: string;
}

export function useChartStyle(): {
  style: ChartPreferences;
  palette: { from: string; to: string; series: string[]; soft: string };
} {
  const { prefs } = useTheme();
  const style = prefs.chartStyle || DEFAULT_CHART_PREFS;
  const base = CHART_PALETTES[style.palette] || CHART_PALETTES.ocean;
  if (style.palette === 'accent') {
    return {
      style,
      palette: {
        from: prefs.accentColor,
        to: base.to,
        series: [prefs.accentColor, ...base.series.slice(1)],
        soft: base.soft,
      },
    };
  }
  return { style, palette: base };
}

function formatCompact(minor: number, precision: number): string {
  const major = minor / Math.pow(10, precision);
  const abs = Math.abs(major);
  const sign = major < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(1)}K`;
  return `${sign}${abs.toFixed(0)}`;
}

/**
 * Signature pill-gradient vertical bar chart inspired by the modern wellness/analytics reference.
 * Dynamically adapts to the user's chart preferences (barStyle, fillStyle, palette, showGrid, showValues).
 */
export const VerticalBarChart: React.FC<{
  data: BarDatum[];
  currency: string;
  precision?: number;
  height?: number;
  emptyText?: string;
  allowNegative?: boolean;
  showAxisTicks?: boolean;
}> = ({
  data,
  currency,
  precision = 2,
  height = 220,
  emptyText = 'No chart data available yet',
  allowNegative = false,
  showAxisTicks = true,
}) => {
  const { style, palette } = useChartStyle();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const { maxAbs, hasNonZero } = useMemo(() => {
    const absVals = data.map((d) => Math.abs(d.value));
    const max = Math.max(...absVals, 0);
    return { maxAbs: max || 1, hasNonZero: max > 0 };
  }, [data]);

  if (!data.length || !hasNonZero) {
    return (
      <div
        style={{ height }}
        className="flex items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 text-xs text-slate-400"
      >
        {emptyText}
      </div>
    );
  }

  const hasNeg = allowNegative && data.some((d) => d.value < 0);
  const radiusClass =
    style.barStyle === 'pill'
      ? 'rounded-full'
      : style.barStyle === 'rounded'
      ? 'rounded-t-xl rounded-b-sm'
      : 'rounded-none';

  const barMaxWidth = style.barStyle === 'pill' ? 22 : style.barStyle === 'rounded' ? 38 : 44;

  const getBarBg = (d: BarDatum) => {
    if (style.fillStyle === 'solid') return d.color || palette.from;
    return `linear-gradient(180deg, ${palette.from} 0%, ${d.color && style.palette === 'mono' ? d.color : palette.to} 100%)`;
  };

  const getCustomBg = (d: BarDatum) => {
    if (style.palette !== 'ocean' && style.palette !== 'emerald' && style.palette !== 'sunset' && style.palette !== 'violet') {
      return getBarBg(d);
    }
    if (style.fillStyle === 'solid') return palette.from;
    return `linear-gradient(180deg, ${palette.from} 0%, ${palette.to} 100%)`;
  };

  return (
    <div className="space-y-3">
      <div className="flex items-stretch gap-2">
        <div
          style={{ height }}
          className={`relative flex-1 flex items-end justify-between gap-2 sm:gap-4 px-2 pt-7 pb-1 ${
            style.showGrid ? 'border-b border-slate-200' : ''
          }`}
        >
          {style.showGrid && (
            <>
              <div className="pointer-events-none absolute inset-x-0 top-7 border-t border-dashed border-slate-200/80" />
              <div
                className="pointer-events-none absolute inset-x-0 border-t border-dashed border-slate-200/80"
                style={{ top: hasNeg ? '52%' : '50%' }}
              />
            </>
          )}
          {hasNeg && (
            <div
              className="pointer-events-none absolute inset-x-0 border-t border-slate-300/70"
              style={{ top: '52%' }}
            />
          )}

          {data.map((d, idx) => {
            const ratio = Math.min(1, Math.abs(d.value) / maxAbs);
            const barPct = Math.max(ratio * 100, d.value !== 0 ? 10 : 0);
            const isNeg = d.value < 0;
            const isHovered = hoveredIdx === idx;
            const bg = isNeg && allowNegative ? '#f43f5e' : getCustomBg(d);

            return (
              <div
                key={d.label}
                className="relative flex-1 h-full flex flex-col justify-end items-center cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                {isHovered && (
                  <div className="absolute -top-1 z-20 -translate-y-full whitespace-nowrap rounded-xl bg-slate-900 px-3 py-1.5 text-[11px] text-white shadow-xl pointer-events-none">
                    <div className="font-semibold">{d.label}</div>
                    <div className="font-mono tabular-nums text-slate-200">
                      {formatMoney(d.value, currency, precision)}
                    </div>
                  </div>
                )}

                {hasNeg ? (
                  <div className="relative w-full h-full flex items-center justify-center">
                    <div className="absolute bottom-[48%] w-full flex justify-center items-end h-[46%]">
                      {!isNeg && (
                        <div
                          className={`w-full transition-all duration-300 ${radiusClass}`}
                          style={{
                            maxWidth: barMaxWidth,
                            height: `${barPct}%`,
                            background: bg,
                            opacity: hoveredIdx === null || isHovered ? 1 : 0.45,
                            boxShadow: isHovered ? `0 8px 20px -4px ${palette.soft}` : undefined,
                          }}
                        />
                      )}
                    </div>
                    <div className="absolute top-[52%] w-full flex justify-center items-start h-[46%]">
                      {isNeg && (
                        <div
                          className={`w-full transition-all duration-300 ${radiusClass}`}
                          style={{
                            maxWidth: barMaxWidth,
                            height: `${barPct}%`,
                            background: bg,
                            opacity: hoveredIdx === null || isHovered ? 1 : 0.45,
                          }}
                        />
                      )}
                    </div>
                  </div>
                ) : (
                  <div
                    className={`w-full transition-all duration-300 ${radiusClass}`}
                    style={{
                      maxWidth: barMaxWidth,
                      height: `${barPct}%`,
                      background: bg,
                      opacity: hoveredIdx === null || isHovered ? 1 : 0.45,
                      transform: isHovered ? 'scaleY(1.04)' : 'scaleY(1)',
                      transformOrigin: 'bottom',
                      boxShadow: isHovered ? `0 10px 22px -6px ${palette.soft}` : undefined,
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Right-side clean Y-axis ticks matching reference */}
        {showAxisTicks && !hasNeg && (
          <div
            style={{ height }}
            className="hidden sm:flex flex-col justify-between pt-6 pb-1 text-[10px] font-medium text-slate-400 tabular-nums shrink-0 text-right w-10"
          >
            <span>{formatCompact(maxAbs, precision)}</span>
            <span>{formatCompact(maxAbs * 0.6, precision)}</span>
            <span>{formatCompact(maxAbs * 0.2, precision)}</span>
          </div>
        )}
      </div>

      {/* Labels */}
      <div className={`flex items-start justify-between gap-2 sm:gap-4 px-2 ${showAxisTicks && !hasNeg ? 'sm:pr-12' : ''}`}>
        {data.map((d, idx) => (
          <div
            key={d.label}
            className={`flex-1 text-center min-w-0 transition-opacity ${
              hoveredIdx === null || hoveredIdx === idx ? 'opacity-100' : 'opacity-50'
            }`}
          >
            <div className="text-[11px] font-medium text-slate-500 truncate">{d.label}</div>
            {style.showValues && (
              <div className="text-[10px] font-mono font-semibold tabular-nums text-slate-700 truncate mt-0.5">
                {formatCompact(d.value, precision)}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * Flowing Smooth Wave / Spline Area Chart matching the bottom-left reference graph.
 */
export const SmoothWaveChart: React.FC<{
  data: BarDatum[];
  currency: string;
  precision?: number;
  height?: number;
}> = ({ data, currency, precision = 2, height = 190 }) => {
  const { style, palette } = useChartStyle();
  const gradId = useId().replace(/:/g, '');
  const [activeIdx, setActiveIdx] = useState<number>(Math.max(0, Math.floor(data.length / 2)));

  const width = 560;
  const padX = 24;
  const padTop = 28;
  const padBottom = 18;
  const chartW = width - padX * 2;
  const chartH = height - padTop - padBottom;

  const { points, linePath, areaPath } = useMemo(() => {
    if (!data.length) return { points: [], linePath: '', areaPath: '' };
    const vals = data.map((d) => Math.max(0, d.value));
    const max = Math.max(...vals, 1);
    const min = Math.min(...vals, 0);
    const range = max - min || 1;
    const stepX = data.length > 1 ? chartW / (data.length - 1) : 0;

    const pts = data.map((d, i) => ({
      x: padX + i * stepX,
      y: padTop + chartH - ((Math.max(0, d.value) - min) / range) * (chartH * 0.82) - chartH * 0.08,
      ...d,
    }));

    let path = '';
    if (pts.length === 1) {
      path = `M ${pts[0].x} ${pts[0].y}`;
    } else if (style.lineStyle === 'straight') {
      path = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
    } else {
      path = `M ${pts[0].x} ${pts[0].y}`;
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const cx = (p0.x + p1.x) / 2;
        path += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
      }
    }

    const baseBottom = padTop + chartH;
    const area =
      pts.length > 1
        ? `${path} L ${pts[pts.length - 1].x} ${baseBottom} L ${pts[0].x} ${baseBottom} Z`
        : '';

    return { points: pts, linePath: path, areaPath: area };
  }, [data, style.lineStyle, chartW, chartH]);

  const safeIdx = Math.min(activeIdx, Math.max(0, points.length - 1));
  const activePt = points[safeIdx];
  const colW = data.length > 1 ? chartW / (data.length - 1) : 60;

  if (!data.length) {
    return (
      <div
        style={{ height }}
        className="flex items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 text-xs text-slate-400"
      >
        No data yet
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="relative w-full">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
          <defs>
            <linearGradient id={`waveStroke-${gradId}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={palette.from} />
              <stop offset="100%" stopColor={palette.to} />
            </linearGradient>
            <linearGradient id={`waveFill-${gradId}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={palette.from} stopOpacity={style.fillStyle === 'solid' ? 0.25 : 0.22} />
              <stop offset="100%" stopColor={palette.to} stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id={`sliceFill-${gradId}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={palette.to} stopOpacity="0.28" />
              <stop offset="100%" stopColor={palette.from} stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {style.showGrid && (
            <>
              <line x1={padX} y1={padTop} x2={width - padX} y2={padTop} stroke="#e2e8f0" strokeDasharray="4 4" />
              <line x1={padX} y1={padTop + chartH / 2} x2={width - padX} y2={padTop + chartH / 2} stroke="#e2e8f0" strokeDasharray="4 4" />
            </>
          )}

          {/* Soft vertical area fill */}
          {areaPath && <path d={areaPath} fill={`url(#waveFill-${gradId})`} />}

          {/* Highlighted vertical slice behind active point (reference signature!) */}
          {activePt && (
            <rect
              x={activePt.x - colW * 0.42}
              y={activePt.y}
              width={colW * 0.84}
              height={padTop + chartH - activePt.y}
              rx={8}
              fill={`url(#sliceFill-${gradId})`}
              className="transition-all duration-200"
            />
          )}

          {/* Flowing spline stroke */}
          <path
            d={linePath}
            fill="none"
            stroke={`url(#waveStroke-${gradId})`}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Interactive hit targets & glowing active dot */}
          {points.map((pt, i) => (
            <g
              key={pt.label}
              className="cursor-pointer"
              onMouseEnter={() => setActiveIdx(i)}
              onClick={() => setActiveIdx(i)}
            >
              <rect
                x={pt.x - colW / 2}
                y={0}
                width={colW}
                height={height}
                fill="transparent"
              />
              {i === safeIdx && (
                <>
                  <circle cx={pt.x} cy={pt.y} r="10" fill={palette.from} opacity="0.2" />
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="6"
                    fill={palette.from}
                    stroke="#ffffff"
                    strokeWidth="2.5"
                  />
                </>
              )}
            </g>
          ))}
        </svg>

        {/* Floating pill readout for active point */}
        {activePt && (
          <div className="flex items-center justify-center -mt-1 mb-1">
            <span className="inline-flex items-center gap-2 rounded-full bg-slate-900 text-white px-3 py-1 text-[11px] font-medium shadow-sm">
              <span className="h-2 w-2 rounded-full" style={{ background: palette.from }} />
              <span>{activePt.label}:</span>
              <span className="font-mono tabular-nums font-semibold">
                {formatMoney(activePt.value, currency, precision)}
              </span>
            </span>
          </div>
        )}
      </div>

      {/* X-axis Labels */}
      <div className="flex items-center justify-between px-2">
        {data.map((d, i) => (
          <button
            key={d.label}
            type="button"
            onClick={() => setActiveIdx(i)}
            className={`flex-1 text-center text-[11px] truncate transition ${
              i === safeIdx ? 'font-bold text-slate-900' : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            {d.label}
          </button>
        ))}
      </div>
    </div>
  );
};

/**
 * Thick rounded-cap gradient Semicircle Arc Gauge matching the bottom-right reference card.
 */
export const ArcGaugeChart: React.FC<{
  percent: number;
  valueLabel: string;
  subtitle: string;
  size?: number;
}> = ({ percent, valueLabel, subtitle, size = 230 }) => {
  const { style, palette } = useChartStyle();
  const gradId = useId().replace(/:/g, '');
  const clamped = Math.max(0, Math.min(100, percent));

  const strokeWidth = 26;
  const r = (size - strokeWidth) / 2 - 8;
  const cx = size / 2;
  const cy = size / 2 + 18;
  // 210° arc sweep (from 165° to 375°)
  const startAngle = 165;
  const totalSweep = 210;
  const endAngle = startAngle + totalSweep;
  const valueAngle = startAngle + (totalSweep * clamped) / 100;

  const toXY = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };

  const arcPath = (a1: number, a2: number) => {
    const p1 = toXY(a1);
    const p2 = toXY(a2);
    const largeArc = a2 - a1 > 180 ? 1 : 0;
    return `M ${p1.x} ${p1.y} A ${r} ${r} 0 ${largeArc} 1 ${p2.x} ${p2.y}`;
  };

  const knob = toXY(valueAngle);

  return (
    <div className="relative flex flex-col items-center justify-center">
      <svg width={size} height={size * 0.72} viewBox={`0 0 ${size} ${size * 0.72}`} className="overflow-visible">
        <defs>
          <linearGradient id={`gaugeGrad-${gradId}`} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={palette.from} />
            <stop offset="100%" stopColor={palette.to} />
          </linearGradient>
        </defs>

        {/* Background Track */}
        <path
          d={arcPath(startAngle, endAngle)}
          fill="none"
          stroke="currentColor"
          className="text-slate-100"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />

        {/* Progress Arc */}
        {clamped > 0 && (
          <path
            d={arcPath(startAngle, Math.max(startAngle + 2, valueAngle))}
            fill="none"
            stroke={style.fillStyle === 'solid' ? palette.from : `url(#gaugeGrad-${gradId})`}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            style={{ filter: `drop-shadow(0 8px 14px ${palette.soft})` }}
          />
        )}

        {/* Knob Icon */}
        {clamped > 0 && (
          <g transform={`translate(${knob.x - 8}, ${knob.y - 8})`}>
            <Zap className="h-4 w-4 text-white fill-white" />
          </g>
        )}
      </svg>

      {/* Center Readout */}
      <div className="absolute bottom-2 flex flex-col items-center text-center">
        <div className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
          {valueLabel}
        </div>
        <div className="text-xs text-slate-500 mt-0.5 max-w-[160px] leading-snug">{subtitle}</div>
      </div>
    </div>
  );
};

/**
 * Interactive SVG Donut chart using the active chart palette.
 */
export const DonutChart: React.FC<{
  data: DonutDatum[];
  currency: string;
  precision?: number;
  centerLabel?: string;
  size?: number;
  emptyText?: string;
}> = ({
  data,
  currency,
  precision = 2,
  centerLabel = 'Total',
  size = 176,
  emptyText = 'No balances recorded yet',
}) => {
  const { palette } = useChartStyle();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const colored = useMemo(
    () =>
      data
        .filter((d) => d.value > 0)
        .map((d, i) => ({
          ...d,
          color: palette.series[i % palette.series.length] || d.color || palette.from,
        })),
    [data, palette]
  );

  const total = useMemo(() => colored.reduce((sum, d) => sum + d.value, 0), [colored]);

  if (total <= 0) {
    return (
      <div className="h-[176px] flex items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 text-xs text-slate-400">
        {emptyText}
      </div>
    );
  }

  const strokeWidth = 24;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let offset = 0;
  const segments = colored.map((d) => {
    const frac = d.value / total;
    const dash = frac * circumference;
    const seg = { ...d, frac, dash, offset };
    offset += dash;
    return seg;
  });

  const activeSeg = hoveredIdx !== null ? segments[hoveredIdx] : null;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            className="text-slate-100"
            strokeWidth={strokeWidth}
          />
          {segments.map((seg, i) => (
            <circle
              key={seg.label}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth={hoveredIdx === i ? strokeWidth + 4 : strokeWidth}
              strokeDasharray={`${seg.dash} ${circumference - seg.dash}`}
              strokeDashoffset={-seg.offset}
              className="transition-all duration-200 cursor-pointer"
              opacity={hoveredIdx === null || hoveredIdx === i ? 1 : 0.4}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-3">
          <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400 truncate max-w-full">
            {activeSeg ? activeSeg.label : centerLabel}
          </span>
          <span className="text-xs font-bold font-mono tabular-nums text-slate-900 mt-0.5 truncate max-w-full">
            {formatMoney(activeSeg ? activeSeg.value : total, currency, precision)}
          </span>
          {activeSeg && (
            <span className="text-[10px] font-semibold" style={{ color: palette.from }}>
              {(activeSeg.frac * 100).toFixed(1)}%
            </span>
          )}
        </div>
      </div>

      <div className="flex-1 w-full space-y-2 min-w-0">
        {segments.map((seg, i) => (
          <div
            key={seg.label}
            className={`flex items-center justify-between gap-3 rounded-xl px-2.5 py-1.5 transition cursor-pointer ${
              hoveredIdx === i ? 'bg-slate-50' : ''
            }`}
            onMouseEnter={() => setHoveredIdx(i)}
            onMouseLeave={() => setHoveredIdx(null)}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
              <span className="text-xs font-medium text-slate-700 truncate">{seg.label}</span>
            </div>
            <div className="text-right shrink-0">
              <div className="text-xs font-mono font-semibold tabular-nums text-slate-900">
                {formatMoney(seg.value, currency, precision)}
              </div>
              <div className="text-[10px] text-slate-400 tabular-nums">{(seg.frac * 100).toFixed(1)}%</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * Horizontal pill-rounded progress bars using active chart style.
 */
export const HorizontalBarList: React.FC<{
  items: Array<{ label: string; value: number; formatted?: string; color?: string; sublabel?: string }>;
  emptyText?: string;
}> = ({ items, emptyText = 'No items to display' }) => {
  const { style, palette } = useChartStyle();
  const maxVal = useMemo(() => Math.max(...items.map((i) => Math.abs(i.value)), 0), [items]);
  const total = useMemo(() => items.reduce((s, i) => s + Math.abs(i.value), 0), [items]);

  if (!items.length || total === 0) {
    return (
      <div className="py-8 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 text-xs text-slate-400">
        {emptyText}
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {items.map((it, idx) => {
        const pct = maxVal > 0 ? Math.max((Math.abs(it.value) / maxVal) * 100, it.value !== 0 ? 4 : 0) : 0;
        const share = total > 0 ? ((Math.abs(it.value) / total) * 100).toFixed(1) : '0.0';
        const c1 = palette.series[idx % palette.series.length] || it.color || palette.from;
        const bg = style.fillStyle === 'solid' ? c1 : `linear-gradient(90deg, ${c1} 0%, ${palette.to} 100%)`;

        return (
          <div key={it.label} className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-700 truncate">
                {it.label}
                {it.sublabel && <span className="text-slate-400 font-normal ml-1">· {it.sublabel}</span>}
              </span>
              <span className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                {it.formatted ?? it.value.toLocaleString()}{' '}
                <span className="text-[10px] font-normal text-slate-400">({share}%)</span>
              </span>
            </div>
            <div className={`h-3 w-full bg-slate-100 overflow-hidden ${style.barStyle === 'sharp' ? 'rounded-none' : 'rounded-full'}`}>
              <div
                className={`h-full transition-all duration-500 ${style.barStyle === 'sharp' ? 'rounded-none' : 'rounded-full'}`}
                style={{ width: `${pct}%`, background: bg }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};

/**
 * Side-by-side comparison bar pair using active chart palette & shape.
 */
export const ComparisonBar: React.FC<{
  leftLabel: string;
  leftValue: number;
  leftColor?: string;
  rightLabel: string;
  rightValue: number;
  rightColor?: string;
  currency: string;
  precision?: number;
}> = ({ leftLabel, leftValue, leftColor, rightLabel, rightValue, rightColor, currency, precision = 2 }) => {
  const { style, palette } = useChartStyle();
  const max = Math.max(Math.abs(leftValue), Math.abs(rightValue), 1);
  const leftPct = Math.max((Math.abs(leftValue) / max) * 100, leftValue !== 0 ? 4 : 0);
  const rightPct = Math.max((Math.abs(rightValue) / max) * 100, rightValue !== 0 ? 4 : 0);
  const shape = style.barStyle === 'sharp' ? 'rounded-none' : 'rounded-full';
  const cLeft = leftColor || palette.from;
  const cRight = rightColor || palette.to;

  return (
    <div className="space-y-3.5">
      <div className="space-y-1.5">
        <div className="flex justify-between text-xs">
          <span className="font-medium text-slate-600">{leftLabel}</span>
          <span className="font-mono font-semibold tabular-nums text-slate-900">
            {formatMoney(leftValue, currency, precision)}
          </span>
        </div>
        <div className={`h-3 w-full bg-slate-100 overflow-hidden ${shape}`}>
          <div
            className={`h-full transition-all duration-500 ${shape}`}
            style={{
              width: `${leftPct}%`,
              background: style.fillStyle === 'solid' ? cLeft : `linear-gradient(90deg, ${cLeft}, ${palette.to})`,
            }}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-xs">
          <span className="font-medium text-slate-600">{rightLabel}</span>
          <span className="font-mono font-semibold tabular-nums text-slate-900">
            {formatMoney(rightValue, currency, precision)}
          </span>
        </div>
        <div className={`h-3 w-full bg-slate-100 overflow-hidden ${shape}`}>
          <div
            className={`h-full transition-all duration-500 ${shape}`}
            style={{
              width: `${rightPct}%`,
              background: style.fillStyle === 'solid' ? cRight : `linear-gradient(90deg, ${palette.from}, ${cRight})`,
            }}
          />
        </div>
      </div>
    </div>
  );
};

/**
 * Signature bottom insight pill from the reference cards.
 */
export const ChartInsightBar: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { style } = useChartStyle();
  if (!style.showInsights) return null;
  return (
    <div className="mt-4 rounded-2xl bg-slate-50 border border-slate-100 px-3.5 py-2.5 flex items-center gap-2 text-xs text-slate-600">
      <Flame className="h-3.5 w-3.5 text-amber-500 shrink-0 fill-amber-400" />
      <span className="leading-snug">{children}</span>
    </div>
  );
};
