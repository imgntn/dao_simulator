'use client';

import { useMemo, useState } from 'react';
import { useSimulationStore } from '@/lib/browser/simulation-store';
import { useActiveSnapshot } from '@/lib/browser/useActiveSnapshot';
import { TreasuryChart } from './TreasuryChart';
import { PriceChart } from './PriceChart';
import { ParticipationChart } from './ParticipationChart';
import { GiniChart } from './GiniChart';
import { AgentDistribution } from './AgentDistribution';
import { ProposalOutcomes } from './ProposalOutcomes';
import { getMetricDefinition } from '@/lib/research/metric-registry';
import type { BuiltinMetricType } from '@/lib/research/experiment-config';

const SPARKLINE_WINDOW = 50;
const MA_WINDOW = 10;
const CHART_POINT_BUDGET = 140;

const SPARKLINE_COLORS: Record<string, string> = {
  Treasury: '#06b6d4',
  'Token Price': '#a855f7',
  Members: '#22c55e',
  Proposals: '#f59e0b',
  Gini: '#ef4444',
  Participation: '#3b82f6',
};

/** Linear regression: returns [slope, intercept] */
function linearRegression(data: number[]): [number, number] {
  const n = data.length;
  if (n < 2) return [0, 0];
  let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += data[i];
    sumXY += i * data[i];
    sumX2 += i * i;
  }
  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
  const intercept = (sumY - slope * sumX) / n;
  return [slope, intercept];
}

/** Moving average with given window */
function movingAverage(data: number[], window: number): number[] {
  const result: number[] = [];
  let sum = 0;
  for (let i = 0; i < data.length; i++) {
    sum += data[i];
    if (i >= window) sum -= data[i - window];
    result.push(sum / Math.min(window, i + 1));
  }
  return result;
}

function sampleHistory<T>(items: T[], budget: number): T[] {
  if (items.length <= budget) return items;
  const stride = Math.ceil(items.length / budget);
  const sampled: T[] = [];
  for (let i = 0; i < items.length; i += stride) sampled.push(items[i]);
  const last = items[items.length - 1];
  if (sampled[sampled.length - 1] !== last) sampled.push(last);
  return sampled;
}

export function MetricsDashboard() {
  const snapshot = useActiveSnapshot();
  const viewingStep = useSimulationStore(s => s.viewingStep);
  const setViewingStep = useSimulationStore(s => s.setViewingStep);
  const history = useSimulationStore(s => s.history);
  const [showTrend, setShowTrend] = useState(false);

  const sparklineData = useMemo(() => {
    const tail = history.slice(-SPARKLINE_WINDOW);
    return {
      treasury: tail.map(s => s.treasuryFunds),
      tokenPrice: tail.map(s => s.tokenPrice),
      members: tail.map(s => s.memberCount),
      proposals: tail.map(s => s.proposalCount),
      gini: tail.map(s => s.gini),
      participation: tail.map(s => s.avgParticipationRate),
    };
  }, [history]);

  const chartHistory = useMemo(
    () => sampleHistory(history, CHART_POINT_BUDGET),
    [history]
  );

  if (!snapshot) {
    return (
      <div className="p-4 text-center text-[var(--sim-text-muted)] text-sm">
        Press Play to start the simulation
      </div>
    );
  }

  return (
    <div className="p-4 space-y-4 flex-1">
      <p className="rounded border border-[var(--sim-border)] px-2 py-1 text-[10px] text-[var(--sim-text-muted)]">
        Single-run snapshots and trajectories are descriptive. Use Evidence mode for replicate-level uncertainty and inference.
      </p>
      {/* Header with controls */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-[10px] text-[var(--sim-text-muted)] cursor-pointer">
            <input
              type="checkbox"
              checked={showTrend}
              onChange={e => setShowTrend(e.target.checked)}
              className="rounded bg-[var(--sim-border-strong)] border-[var(--sim-border-strong)] text-[var(--sim-accent-hover)] focus:ring-[var(--sim-accent-ring)]"
            />
            Trends
          </label>
        </div>
        {viewingStep !== null && (
          <button
            type="button"
            onClick={() => setViewingStep(null)}
            className="rounded border border-amber-500/50 bg-amber-500/15 px-2 py-0.5 text-[10px] font-mono text-amber-300 hover:bg-amber-500/25"
          >
            Step {viewingStep} · Jump to Live
          </button>
        )}
      </div>

      {/* Live Governance Mechanics & RL Telemetry */}
      {(snapshot.governanceExtras || snapshot.learningMetrics) && (
        <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
          {snapshot.governanceExtras?.useRealGovernance && (
            <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-emerald-300">
              Twin Real Gov
            </span>
          )}
          {snapshot.governanceExtras && snapshot.governanceExtras.activeDelegations > 0 && (
            <span className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-amber-300">
              Delegations: {snapshot.governanceExtras.activeDelegations}
            </span>
          )}
          {snapshot.governanceExtras && snapshot.governanceExtras.timelockQueueCount > 0 && (
            <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 text-cyan-300">
              Timelock: {snapshot.governanceExtras.timelockQueueCount}
            </span>
          )}
          {snapshot.governanceExtras && snapshot.governanceExtras.rageQuitCount > 0 && (
            <span className="rounded border border-rose-500/30 bg-rose-500/10 px-1.5 py-0.5 text-rose-300">
              RageQuits: {snapshot.governanceExtras.rageQuitCount}
            </span>
          )}
          {snapshot.governanceExtras && snapshot.governanceExtras.veLockedRatio > 0 && (
            <span className="rounded border border-purple-500/30 bg-purple-500/10 px-1.5 py-0.5 text-purple-300">
              veLocked: {(snapshot.governanceExtras.veLockedRatio * 100).toFixed(0)}%
            </span>
          )}
          {snapshot.governanceExtras?.predictionMarket && (
            <span className="rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 text-sky-300">
              Futarchy YES {(snapshot.governanceExtras.predictionMarket.yesPrice * 100).toFixed(0)}% / NO {(snapshot.governanceExtras.predictionMarket.noPrice * 100).toFixed(0)}%
            </span>
          )}
          {snapshot.learningMetrics && snapshot.learningMetrics.agentCount > 0 && (
            <span className="rounded border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.5 text-indigo-300">
              RL ({snapshot.learningMetrics.agentCount}) · AvgR {snapshot.learningMetrics.avgReward.toFixed(2)} · Eps {(snapshot.learningMetrics.avgExplorationRate * 100).toFixed(0)}%
            </span>
          )}
        </div>
      )}

      {/* Key Metrics */}
      <div className="grid grid-cols-2 gap-2 metrics-grid-responsive">
        <MetricCard metricId="final_treasury" label="Treasury" value={formatCompact(snapshot.treasuryFunds)} data={sparklineData.treasury} color={SPARKLINE_COLORS.Treasury} showTrend={showTrend} />
        <MetricCard metricId="final_token_price" label="Token Price" value={`$${snapshot.tokenPrice.toFixed(2)}`} data={sparklineData.tokenPrice} color={SPARKLINE_COLORS['Token Price']} showTrend={showTrend} />
        <MetricCard metricId="final_member_count" label="Members" value={snapshot.memberCount.toString()} data={sparklineData.members} color={SPARKLINE_COLORS.Members} showTrend={showTrend} />
        <MetricCard metricId="total_proposals" label="Proposals" value={snapshot.proposalCount.toString()} data={sparklineData.proposals} color={SPARKLINE_COLORS.Proposals} showTrend={showTrend} />
        <MetricCard metricId="final_gini" label="Gini" value={snapshot.gini.toFixed(3)} data={sparklineData.gini} color={SPARKLINE_COLORS.Gini} showTrend={showTrend} />
        <MetricCard metricId="voter_participation_rate" label="Participation" value={`${(snapshot.avgParticipationRate * 100).toFixed(1)}%`} data={sparklineData.participation} color={SPARKLINE_COLORS.Participation} showTrend={showTrend} />
      </div>

      {/* Charts */}
      <TreasuryChart history={chartHistory} />
      <PriceChart history={chartHistory} />
      <ParticipationChart history={chartHistory} />
      <GiniChart history={chartHistory} />
      <AgentDistribution agents={snapshot.agents} />
      <ProposalOutcomes snapshot={snapshot} />
    </div>
  );
}

function Sparkline({ data, color, width = 80, height = 24, showTrend = false }: { data: number[]; color: string; width?: number; height?: number; showTrend?: boolean }) {
  if (data.length < 2) return null;

  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;

  const toY = (v: number) => height - ((v - min) / range) * (height - 2) - 1;
  const toX = (i: number) => (i / (data.length - 1)) * width;

  const points = data
    .map((v, i) => `${toX(i)},${toY(v)}`)
    .join(' ');

  // Compute trend overlays
  let trendLine = '';
  let maLine = '';

  if (showTrend && data.length >= 3) {
    // Linear regression
    const [slope, intercept] = linearRegression(data);
    const startY = toY(intercept);
    const endY = toY(slope * (data.length - 1) + intercept);
    trendLine = `${toX(0)},${startY} ${toX(data.length - 1)},${endY}`;

    // Moving average
    const ma = movingAverage(data, MA_WINDOW);
    maLine = ma.map((v, i) => `${toX(i)},${toY(v)}`).join(' ');
  }

  return (
    <svg width={width} height={height} className="mt-1">
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={0.7}
      />
      {showTrend && trendLine && (
        <>
          {/* Trend line (dashed) */}
          <polyline
            points={trendLine}
            fill="none"
            stroke={color}
            strokeWidth={1}
            strokeDasharray="3 2"
            opacity={0.4}
          />
          {/* Moving average (dotted) */}
          {maLine && (
            <polyline
              points={maLine}
              fill="none"
              stroke={color}
              strokeWidth={1}
              strokeDasharray="1 2"
              opacity={0.35}
            />
          )}
        </>
      )}
    </svg>
  );
}

function MetricCard({
  metricId,
  label,
  value,
  data,
  color,
  showTrend,
}: {
  metricId: BuiltinMetricType;
  label: string;
  value: string;
  data?: number[];
  color?: string;
  showTrend?: boolean;
}) {
  const definition = getMetricDefinition(metricId);
  return (
    <div
      className="bg-[var(--sim-surface)] rounded px-3 py-2 border border-[var(--sim-border)] transition-colors hover:bg-[var(--sim-surface-hover,rgba(255,255,255,0.03))]"
      title={`${definition.construct}. Unit: ${definition.unit}. ${definition.interpretationLimits}`}
      aria-label={`${label}: ${value}. Unit ${definition.unit}. Single-run descriptive value.`}
    >
      <div className="text-[10px] text-[var(--sim-text-muted)] uppercase tracking-wider">{label}</div>
      <div className="text-sm font-mono text-[var(--sim-text)] mt-0.5">{value}</div>
      <div className="text-[9px] text-[var(--sim-text-dim)]">{definition.unit}</div>
      {data && color && <Sparkline data={data} color={color} showTrend={showTrend} />}
    </div>
  );
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toFixed(0);
}
