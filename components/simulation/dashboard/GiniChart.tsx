'use client';

import type { SimulationSnapshot } from '@/lib/browser/worker-protocol';
import { MetricLineChart } from './MetricLineChart';

export function GiniChart({ history }: { history: SimulationSnapshot[] }) {
  return (
    <MetricLineChart
      title="Token Inequality (Gini)"
      label="Gini"
      history={history}
      accessor={s => s.gini}
      stroke="#fb923c"
      yWidth={40}
      domain={[0, 1]}
      tickFormatter={v => v.toFixed(2)}
      tooltipFormatter={v => v.toFixed(4)}
    />
  );
}
