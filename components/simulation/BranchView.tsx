'use client';

import { useMemo, useState } from 'react';
import { useBranchStore } from '@/lib/browser/branch-store';
import { useSimulationStore } from '@/lib/browser/simulation-store';
import type { BrowserSimConfig, SimulationSnapshot } from '@/lib/browser/worker-protocol';

const INTERVENTION_RULES = [
  { value: 'quadratic', label: 'Quadratic Voting' },
  { value: 'majority', label: 'Simple Majority' },
  { value: 'supermajority', label: 'Supermajority' },
  { value: 'conviction', label: 'Conviction Voting' },
  { value: 'optimistic', label: 'Optimistic' },
  { value: 'ranked_choice', label: 'Ranked Choice (IRV)' },
  { value: 'futarchy', label: 'Futarchy (LMSR)' },
];

export function BranchView() {
  const active = useBranchStore(s => s.active);
  const status = useBranchStore(s => s.status);
  const error = useBranchStore(s => s.error);
  const forkStep = useBranchStore(s => s.forkStep);
  const branchConfig = useBranchStore(s => s.branchConfig);
  const branchHistory = useBranchStore(s => s.branchHistory);
  const intervention = useBranchStore(s => s.intervention);
  const launchCounterfactual = useBranchStore(s => s.launchCounterfactual);
  const startBranchLoop = useBranchStore(s => s.startBranchLoop);
  const pauseBranchLoop = useBranchStore(s => s.pauseBranchLoop);
  const stepBranch = useBranchStore(s => s.stepBranch);
  const closeBranch = useBranchStore(s => s.closeBranch);

  const history = useSimulationStore(s => s.history);
  const calibrationProfiles = useSimulationStore(s => s.calibrationProfiles);
  const marketData = useSimulationStore(s => s.marketData);
  const forkState = useSimulationStore(s => s.forkState);

  const [altRule, setAltRule] = useState<string>('quadratic');
  const [altQuorum, setAltQuorum] = useState<number>(Math.round((branchConfig?.governanceQuorumPercentage ?? 0.15) * 100));
  const [altBlackSwan, setAltBlackSwan] = useState<boolean>(branchConfig?.blackSwanEnabled ?? false);
  const [altForum, setAltForum] = useState<boolean>(branchConfig?.forumEnabled ?? true);

  const postForkMain = useMemo(
    () => history.filter(s => s.step >= forkStep),
    [history, forkStep]
  );

  if (!active) {
    return (
      <div className="p-8 text-center text-[var(--sim-text-muted)] space-y-3">
        <p className="text-sm font-medium text-[var(--sim-text)]">Counterfactual What-If Branching</p>
        <p className="text-xs max-w-md mx-auto">
          Fork from the current step using the exact same random seed, change a governance rule or shock toggle, and watch both trajectories diverge side by side.
        </p>
        <button
          type="button"
          onClick={() => forkState()}
          className="px-4 py-2 rounded text-xs font-medium bg-[var(--sim-accent-bold)] hover:bg-[var(--sim-accent-hover)] text-white"
        >
          Fork From Current Step
        </button>
      </div>
    );
  }

  const metrics: Array<{
    key: string;
    label: string;
    color: string;
    higherIsBetter: boolean;
    accessor: (s: SimulationSnapshot) => number;
    format: (v: number) => string;
  }> = [
    {
      key: 'treasury',
      label: 'Treasury',
      color: '#06b6d4',
      higherIsBetter: true,
      accessor: s => s.treasuryFunds,
      format: formatDelta,
    },
    {
      key: 'price',
      label: 'Token Price',
      color: '#a855f7',
      higherIsBetter: true,
      accessor: s => s.tokenPrice,
      format: v => `${v >= 0 ? '+' : ''}$${v.toFixed(3)}`,
    },
    {
      key: 'gini',
      label: 'Gini (lower better)',
      color: '#ef4444',
      higherIsBetter: false,
      accessor: s => s.gini,
      format: v => `${v >= 0 ? '+' : ''}${v.toFixed(3)}`,
    },
    {
      key: 'participation',
      label: 'Participation',
      color: '#3b82f6',
      higherIsBetter: true,
      accessor: s => s.avgParticipationRate,
      format: v => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}%`,
    },
  ];

  const handleLaunch = (overrideChanges?: Partial<BrowserSimConfig>) => {
    if (!calibrationProfiles || !marketData) return;
    const changes: Partial<BrowserSimConfig> = overrideChanges ?? {
      governanceRule: altRule,
      governanceQuorumPercentage: altQuorum / 100,
      blackSwanEnabled: altBlackSwan,
      forumEnabled: altForum,
    };
    launchCounterfactual(changes, calibrationProfiles, marketData);
  };

  return (
    <div className="p-4 space-y-4 max-w-4xl mx-auto">
      {/* One-click Counterfactual Presets */}
      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
        <span className="text-[var(--sim-text-dim)] uppercase tracking-wider font-semibold mr-1">Quick What-If:</span>
        <button
          type="button"
          onClick={() => {
            setAltRule('quadratic');
            handleLaunch({ governanceRule: 'quadratic', governanceQuorumPercentage: 0.15 });
          }}
          className="rounded border border-[var(--sim-border)] bg-[var(--sim-surface)] px-2 py-1 text-[var(--sim-text-muted)] hover:border-[var(--sim-accent)] hover:text-[var(--sim-accent)]"
        >
          Quadratic Defense
        </button>
        <button
          type="button"
          onClick={() => {
            handleLaunch({ snapshotProtectionEnabled: false });
          }}
          className="rounded border border-[var(--sim-border)] bg-[var(--sim-surface)] px-2 py-1 text-[var(--sim-text-muted)] hover:border-amber-400 hover:text-amber-300"
        >
          Disable Snapshots
        </button>
        <button
          type="button"
          onClick={() => {
            setAltBlackSwan(true);
            handleLaunch({ blackSwanEnabled: true, blackSwanFrequency: 4, blackSwanSeverityScale: 0.8 });
          }}
          className="rounded border border-[var(--sim-border)] bg-[var(--sim-surface)] px-2 py-1 text-[var(--sim-text-muted)] hover:border-rose-400 hover:text-rose-300"
        >
          Inject Crisis Regime
        </button>
      </div>
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[var(--sim-text)]">Counterfactual Branch View</h3>
          <p className="text-[11px] text-[var(--sim-text-muted)]">
            Forked at step <span className="font-mono text-[var(--sim-accent)]">{forkStep}</span> · Seed{' '}
            <span className="font-mono">{branchConfig?.seed ?? 42}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          {status === 'running' && (
            <button type="button" onClick={pauseBranchLoop} className="px-2.5 py-1 text-xs rounded bg-amber-600 text-white">
              Pause Branch
            </button>
          )}
          {status === 'paused' && (
            <>
              <button type="button" onClick={startBranchLoop} className="px-2.5 py-1 text-xs rounded bg-[var(--sim-accent-bold)] text-white">
                Resume Branch
              </button>
              <button type="button" onClick={stepBranch} className="px-2.5 py-1 text-xs rounded bg-[var(--sim-border)] text-[var(--sim-text)]">
                Step
              </button>
            </>
          )}
          <button
            type="button"
            onClick={closeBranch}
            className="px-2.5 py-1 text-xs rounded bg-red-700/80 hover:bg-red-600 text-white"
          >
            Close Branch
          </button>
        </div>
      </div>

      {/* Counterfactual intervention builder */}
      <div className="rounded border border-[var(--sim-border)] bg-[var(--sim-surface)] p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sim-text-secondary)]">
            What-If Intervention (Applied at Step {forkStep})
          </div>
          <div className="text-[10px] font-mono text-[var(--sim-text-dim)]">
            Baseline: {branchConfig?.daoId} · {branchConfig?.governanceRule || 'default'}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-[var(--sim-text-muted)]">Counterfactual Rule</span>
            <select
              value={altRule}
              onChange={e => setAltRule(e.target.value)}
              className="rounded border border-[var(--sim-border)] bg-[var(--sim-bg)] px-2 py-1 text-xs text-[var(--sim-text)]"
            >
              {INTERVENTION_RULES.map(r => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-[var(--sim-text-muted)]">Quorum ({altQuorum}%)</span>
            <input
              type="range"
              min={5}
              max={60}
              value={altQuorum}
              onChange={e => setAltQuorum(Number(e.target.value))}
              className="mt-1"
              style={{ accentColor: 'var(--sim-accent)' }}
            />
          </label>

          <div className="flex flex-col justify-center gap-1.5 pl-1">
            <label className="flex items-center gap-1.5 text-[11px] text-[var(--sim-text-muted)]">
              <input type="checkbox" checked={altBlackSwan} onChange={e => setAltBlackSwan(e.target.checked)} />
              Black Swans
            </label>
            <label className="flex items-center gap-1.5 text-[11px] text-[var(--sim-text-muted)]">
              <input type="checkbox" checked={altForum} onChange={e => setAltForum(e.target.checked)} />
              Forum Discussion
            </label>
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => handleLaunch()}
              disabled={status === 'forking' || !calibrationProfiles}
              className="w-full px-3 py-1.5 rounded text-xs font-medium bg-[var(--sim-accent-bold)] hover:bg-[var(--sim-accent-hover)] text-white disabled:opacity-40"
            >
              {status === 'forking' ? `Replaying to ${forkStep}…` : 'Run Counterfactual'}
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-xs text-red-300">
            {error}
          </div>
        )}
      </div>

      {/* Dual-trajectory divergence charts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {metrics.map(m => {
          const baseSeries = postForkMain.map(m.accessor);
          const branchSeries = branchHistory.map(m.accessor);
          const latestBase = baseSeries[baseSeries.length - 1];
          const latestBranch = branchSeries[branchSeries.length - 1];
          const delta = latestBase !== undefined && latestBranch !== undefined ? latestBranch - latestBase : null;
          const isGood = delta !== null && (m.higherIsBetter ? delta > 0 : delta < 0);

          return (
            <div key={m.key} className="bg-[var(--sim-surface)] rounded px-3 py-2.5 border border-[var(--sim-border)]">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-[var(--sim-text-muted)] uppercase tracking-wider">{m.label}</span>
                {delta !== null && (
                  <span className={`text-[10px] font-mono ${delta === 0 ? 'text-[var(--sim-text-dim)]' : isGood ? 'text-emerald-400' : 'text-rose-400'}`}>
                    Δ {m.format(delta)}
                  </span>
                )}
              </div>
              <DualDivergenceSparkline baseData={baseSeries} branchData={branchSeries} color={m.color} />
              <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-[var(--sim-text-dim)]">
                <span>--- Baseline ({baseSeries.length} pts)</span>
                <span style={{ color: m.color }}>
                  ─── Branch ({intervention.governanceRule || altRule}, {branchSeries.length} pts)
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DualDivergenceSparkline({
  baseData,
  branchData,
  color,
  width = 280,
  height = 56,
}: {
  baseData: number[];
  branchData: number[];
  color: string;
  width?: number;
  height?: number;
}) {
  const combined = [...baseData, ...branchData];
  if (combined.length < 2) {
    return <div className="h-14 flex items-center text-[10px] text-[var(--sim-text-muted)]">Click &ldquo;Run Counterfactual&rdquo; to simulate divergence…</div>;
  }

  const min = Math.min(...combined);
  const max = Math.max(...combined);
  const range = max - min || 1;
  const maxLen = Math.max(baseData.length, branchData.length, 2);

  const toPoints = (arr: number[]) =>
    arr
      .map((v, i) => {
        const x = (i / (maxLen - 1)) * width;
        const y = height - ((v - min) / range) * (height - 6) - 3;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="mt-1.5 w-full h-14">
      {baseData.length >= 2 && (
        <polyline
          points={toPoints(baseData)}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.25}
          strokeDasharray="3 3"
          opacity={0.45}
        />
      )}
      {branchData.length >= 2 && (
        <polyline
          points={toPoints(branchData)}
          fill="none"
          stroke={color}
          strokeWidth={2}
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

function formatDelta(d: number): string {
  const sign = d >= 0 ? '+' : '';
  if (Math.abs(d) >= 1_000_000) return `${sign}${(d / 1_000_000).toFixed(1)}M`;
  if (Math.abs(d) >= 1_000) return `${sign}${(d / 1_000).toFixed(1)}K`;
  return `${sign}${d.toFixed(2)}`;
}
