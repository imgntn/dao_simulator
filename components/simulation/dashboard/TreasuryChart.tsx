'use client';

import type { SimulationSnapshot } from '@/lib/browser/worker-protocol';
import { compactNumber } from '@/lib/ui/format';
import { MetricLineChart, ChartWrapper } from './MetricLineChart';

export function TreasuryChart({ history }: { history: SimulationSnapshot[] }) {
  return (
    <MetricLineChart
      title="Treasury Balance"
      label="Treasury"
      history={history}
      accessor={s => s.treasuryFunds}
      stroke="#22d3ee"
      yWidth={50}
      tickFormatter={v => compactNumber(v, '0')}
      tooltipFormatter={v => compactNumber(v, '0')}
    />
  );
}

export { ChartWrapper };
