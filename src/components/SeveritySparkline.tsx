import { useState } from 'react';
import type { SymptomLog } from '../types';
import { formatShortDate } from '../utils/dateFormat';

interface SeveritySparklineProps {
  logs: SymptomLog[];
}

const LEVEL_Y: Record<'Low' | 'Medium' | 'High', number> = {
  Low: 46,
  Medium: 28,
  High: 10,
};

const LEVEL_COLOR: Record<'Low' | 'Medium' | 'High', string> = {
  Low: '#059669',
  Medium: '#d97706',
  High: '#dc2626',
};

const LEVEL_PILL: Record<'Low' | 'Medium' | 'High', string> = {
  Low: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Medium: 'bg-amber-50 text-amber-900 border-amber-200',
  High: 'bg-red-50 text-red-800 border-red-200',
};

function shortMonthDay(isoDate: string): string {
  const full = formatShortDate(isoDate);
  // e.g., "19 Dec 2026" -> "19 Dec"
  return full.split(' ').slice(0, 2).join(' ');
}

export function SeveritySparkline({ logs }: SeveritySparklineProps) {
  const ordered = [...logs]
    .sort((a, b) => a.loggedAt.localeCompare(b.loggedAt))
    .slice(-14);

  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  if (ordered.length < 2) return null;

  const width = 320;
  const height = 56;
  const padLeft = 34;
  const padRight = 12;
  const usableW = width - padLeft - padRight;
  const step = usableW / (ordered.length - 1);

  const points = ordered.map((log, i) => ({
    x: padLeft + i * step,
    y: LEVEL_Y[log.severity],
    severity: log.severity,
    date: log.date,
    fine: log.feelingFine,
    symptoms: log.symptoms,
    freeText: log.freeText,
  }));

  const polyline = points.map((p) => `${p.x.toFixed(1)},${p.y}`).join(' ');
  const activePoint = selectedIdx !== null ? points[selectedIdx] ?? null : null;
  const firstDate = shortMonthDay(points[0].date);
  const lastDate = shortMonthDay(points[points.length - 1].date);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Severity Trend (Last {points.length} Check-Ins)
        </p>
        <div className="flex items-center gap-2 text-[10px] font-semibold text-slate-500">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-600" /> Low
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-600" /> Med
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-red-600" /> High
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-16 overflow-visible"
        role="img"
        aria-label="Symptom severity trend chart"
      >
        <text x={2} y={13} fontSize="8" fill="#94a3b8" fontWeight="600">
          High
        </text>
        <text x={2} y={31} fontSize="8" fill="#94a3b8" fontWeight="600">
          Med
        </text>
        <text x={2} y={49} fontSize="8" fill="#94a3b8" fontWeight="600">
          Low
        </text>

        <line x1={padLeft} y1={10} x2={width - padRight} y2={10} stroke="#fee2e2" strokeDasharray="3 3" />
        <line x1={padLeft} y1={28} x2={width - padRight} y2={28} stroke="#fef3c7" strokeDasharray="3 3" />
        <line x1={padLeft} y1={46} x2={width - padRight} y2={46} stroke="#d1fae5" strokeDasharray="3 3" />
        <polyline
          fill="none"
          stroke="#0f766e"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polyline}
        />
        {points.map((p, idx) => {
          const isSelected = selectedIdx === idx;
          return (
            <g
              key={`${p.date}-${idx}`}
              onClick={() => setSelectedIdx(isSelected ? null : idx)}
              className="cursor-pointer"
              role="button"
              tabIndex={0}
              aria-label={`${shortMonthDay(p.date)}: ${p.fine ? 'Feeling fine' : p.severity}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedIdx(isSelected ? null : idx);
                }
              }}
            >
              {/* Larger invisible hit target for easy mobile tapping */}
              <circle cx={p.x} cy={p.y} r={11} fill="transparent" />
              <circle
                cx={p.x}
                cy={p.y}
                r={isSelected ? 5.5 : 3.75}
                fill={LEVEL_COLOR[p.severity]}
                stroke={isSelected ? '#0f172a' : '#ffffff'}
                strokeWidth={isSelected ? 2 : 1.5}
              >
                <title>
                  {shortMonthDay(p.date)}: {p.fine ? 'Feeling fine' : p.severity}
                </title>
              </circle>
            </g>
          );
        })}
      </svg>

      {/* Visible start / end dates on mobile */}
      <div className="flex items-center justify-between text-[10px] font-medium text-slate-400 pl-8 pr-2">
        <span>{firstDate}</span>
        <span className="no-print text-[10px] text-slate-400">
          Tap a dot for details
        </span>
        <span>{lastDate}</span>
      </div>

      {/* Inline tap callout */}
      {activePoint && (
        <div
          className={`no-print rounded-xl border px-3 py-1.5 text-xs font-medium ${LEVEL_PILL[activePoint.severity]}`}
        >
          <strong>{shortMonthDay(activePoint.date)}</strong> —{' '}
          {activePoint.fine ? (
            'Feeling fine'
          ) : (
            <>
              <strong>{activePoint.severity}</strong>
              {activePoint.symptoms.length > 0
                ? ` • ${activePoint.symptoms.join(', ')}`
                : activePoint.freeText
                  ? ` • ${activePoint.freeText}`
                  : ''}
            </>
          )}
        </div>
      )}
    </div>
  );
}
