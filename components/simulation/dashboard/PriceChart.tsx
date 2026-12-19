'use client';

import type { SimulationSnapshot } from '@/lib/browser/worker-protocol';
import { MetricLineChart } from './MetricLineChart';

export function PriceChart({ history }: { history: SimulationSnapshot[] }) {
  return (
    <MetricLineChart
      title="Token Price"
      label="Price"
      history={history}
      accessor={s => s.tokenPrice}
      stroke="#a78bfa"
      yWidth={50}
      tickFormatter={v => `$${v.toFixed(2)}`}
      tooltipFormatter={v => `$${v.toFixed(4)}`}
    />
  );
}
