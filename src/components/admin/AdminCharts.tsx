import React, { useState } from 'react';

export interface ChartPoint {
  label: string;
  value: number;
  secondary?: number;
}

export const RevenueBarChart: React.FC<{
  data: ChartPoint[];
  valuePrefix?: string;
}> = ({ data, valuePrefix = '$' }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const maxVal = Math.max(1, ...data.map((d) => d.value));

  return (
    <div className="space-y-3">
      <div className="relative h-48 flex items-end gap-2 pt-6 pb-2 border-b border-stone-200 dark:border-white/10">
        {data.map((pt, idx) => {
          const pct = Math.max(4, Math.round((pt.value / maxVal) * 100));
          const active = hoverIdx === idx;
          return (
            <div
              key={pt.label}
              className="flex-1 flex flex-col items-center justify-end h-full relative group"
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
            >
              {active && (
                <div className="absolute -top-1 z-10 px-2 py-1 rounded-lg bg-[#2A1C19] text-white text-[11px] font-semibold tabular-nums whitespace-nowrap shadow-lg">
                  {pt.label}: {valuePrefix}
                  {pt.value.toFixed(2)}
                </div>
              )}
              <div
                style={{ height: `${pct}%` }}
                className={`w-full max-w-[36px] rounded-t-lg transition-all duration-150 ${
                  active
                    ? 'bg-[#E86F52]'
                    : 'bg-gradient-to-t from-[#B43E46] to-[#E86F52]'
                }`}
              />
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between gap-2 text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
        {data.map((pt) => (
          <span key={pt.label} className="flex-1 text-center truncate">
            {pt.label}
          </span>
        ))}
      </div>
    </div>
  );
};

export const UserGrowthLineChart: React.FC<{ data: ChartPoint[] }> = ({ data }) => {
  const width = 520;
  const height = 180;
  const padX = 24;
  const padY = 20;
  const maxVal = Math.max(1, ...data.map((d) => d.value));
  const stepX = data.length > 1 ? (width - padX * 2) / (data.length - 1) : 0;

  const coords = data.map((d, i) => {
    const x = padX + i * stepX;
    const y = height - padY - (d.value / maxVal) * (height - padY * 2);
    return { x, y, ...d };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x},${c.y}`).join(' ');
  const areaPath =
    coords.length > 0
      ? `${linePath} L${coords[coords.length - 1].x},${height - padY} L${coords[0].x},${height - padY} Z`
      : '';

  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-48 overflow-visible">
        <defs>
          <linearGradient id="cottageGrowthGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#E86F52" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#E86F52" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <line
          x1={padX}
          y1={height - padY}
          x2={width - padX}
          y2={height - padY}
          stroke="currentColor"
          className="text-stone-200 dark:text-white/10"
        />
        {areaPath && <path d={areaPath} fill="url(#cottageGrowthGrad)" />}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke="#E86F52"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {coords.map((c) => (
          <g key={c.label}>
            <circle cx={c.x} cy={c.y} r="4" fill="#B43E46" stroke="#ffffff" strokeWidth="1.5" />
            <text
              x={c.x}
              y={c.y - 10}
              textAnchor="middle"
              className="fill-stone-600 dark:fill-stone-300 text-[10px] font-semibold tabular-nums"
            >
              {c.value}
            </text>
          </g>
        ))}
      </svg>
      <div className="flex items-center justify-between gap-2 text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
        {data.map((pt) => (
          <span key={pt.label} className="flex-1 text-center truncate">
            {pt.label}
          </span>
        ))}
      </div>
    </div>
  );
};
