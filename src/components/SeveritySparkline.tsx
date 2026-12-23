import type { SymptomLog } from '../types';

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

export function SeveritySparkline({ logs }: SeveritySparklineProps) {
  const ordered = [...logs]
    .sort((a, b) => a.loggedAt.localeCompare(b.loggedAt))
    .slice(-14);

  if (ordered.length < 2) return null;

  const width = 320;
  const height = 56;
  const padX = 14;
  const step = (width - padX * 2) / (ordered.length - 1);

  const points = ordered.map((log, i) => ({
    x: padX + i * step,
    y: LEVEL_Y[log.severity],
    severity: log.severity,
    date: log.date,
    fine: log.feelingFine,
  }));

  const polyline = points.map((p) => `${p.x.toFixed(1)},${p.y}`).join(' ');

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
      <div className="flex items-center justify-between mb-1.5">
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
        className="w-full h-14 overflow-visible"
        role="img"
        aria-label="Symptom severity trend chart"
      >
        <line x1={padX} y1={10} x2={width - padX} y2={10} stroke="#fee2e2" strokeDasharray="3 3" />
        <line x1={padX} y1={28} x2={width - padX} y2={28} stroke="#fef3c7" strokeDasharray="3 3" />
        <line x1={padX} y1={46} x2={width - padX} y2={46} stroke="#d1fae5" strokeDasharray="3 3" />
        <polyline
          fill="none"
          stroke="#0f766e"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polyline}
        />
        {points.map((p, idx) => (
          <circle
            key={`${p.date}-${idx}`}
            cx={p.x}
            cy={p.y}
            r={3.5}
            fill={LEVEL_COLOR[p.severity]}
            stroke="#ffffff"
            strokeWidth="1.5"
          >
            <title>
              {p.date}: {p.fine ? 'Feeling fine' : p.severity}
            </title>
          </circle>
        ))}
      </svg>
    </div>
  );
}
