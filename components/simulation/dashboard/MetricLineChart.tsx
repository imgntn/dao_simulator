'use client';

import { useMemo } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import type { SimulationSnapshot } from '@/lib/browser/worker-protocol';

export function ChartWrapper({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-[var(--sim-surface)] rounded border border-[var(--sim-border)] p-3">
      <h3 className="text-[10px] text-[var(--sim-text-muted)] uppercase tracking-wider mb-2">{title}</h3>
      {children}
    </div>
  );
}

export interface MetricLineChartProps {
  title: string;
  label: string;
  history: SimulationSnapshot[];
  accessor: (s: SimulationSnapshot) => number;
  stroke: string;
  yWidth?: number;
  domain?: [number, number];
  tickFormatter?: (value: number) => string;
  tooltipFormatter?: (value: number) => string;
}

/**
 * Unified Recharts line chart card shared by GiniChart, ParticipationChart,
 * PriceChart, and TreasuryChart.
 */
export function MetricLineChart({
  title,
  label,
  history,
  accessor,
  stroke,
  yWidth = 45,
  domain,
  tickFormatter,
  tooltipFormatter,
}: MetricLineChartProps) {
  const data = useMemo(
    () => history.map(s => ({ step: s.step, value: accessor(s) })),
    [history, accessor]
  );

  if (data.length < 2) return null;

  return (
    <ChartWrapper title={title}>
      <ResponsiveContainer width="100%" height={120}>
        <LineChart data={data}>
          <XAxis dataKey="step" tick={{ fontSize: 10 }} stroke="#555" />
          <YAxis
            tick={{ fontSize: 10 }}
            stroke="#555"
            width={yWidth}
            domain={domain}
            tickFormatter={tickFormatter}
          />
          <Tooltip
            contentStyle={{ background: '#111', border: '1px solid #333', fontSize: 11 }}
            labelStyle={{ color: '#888' }}
            formatter={(v: number) => [tooltipFormatter ? tooltipFormatter(v) : String(v), label]}
          />
          <Line type="monotone" dataKey="value" stroke={stroke} strokeWidth={1.5} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </ChartWrapper>
  );
}
