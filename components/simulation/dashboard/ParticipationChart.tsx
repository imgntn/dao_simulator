'use client';

import type { SimulationSnapshot } from '@/lib/browser/worker-protocol';
import { MetricLineChart } from './MetricLineChart';

export function ParticipationChart({ history }: { history: SimulationSnapshot[] }) {
  return (
    <MetricLineChart
      title="Voter Participation"
      label="Participation"
      history={history}
      accessor={s => s.avgParticipationRate * 100}
      stroke="#34d399"
      yWidth={40}
      domain={[0, 100]}
      tickFormatter={v => `${v.toFixed(0)}%`}
      tooltipFormatter={v => `${v.toFixed(1)}%`}
    />
  );
}
