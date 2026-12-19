'use client';

import { useState, useCallback } from 'react';
import { useMultiRunStore } from '@/lib/browser/multi-run-store';
import { useSimulationStore } from '@/lib/browser/simulation-store';
import { useAnalytics } from '@/components/analytics/AnalyticsProvider';
import { ANALYTICS_EVENTS } from '@/lib/analytics/events';

const RUN_COUNTS = [3, 5, 10];

export function MultiRunPanel() {
  const running = useMultiRunStore(s => s.running);
  const totalRuns = useMultiRunStore(s => s.totalRuns);
  const completedRuns = useMultiRunStore(s => s.completedRuns);
  const failedRuns = useMultiRunStore(s => s.failedRuns);
  const runError = useMultiRunStore(s => s.error);
  const stats = useMultiRunStore(s => s.stats);
  const startRuns = useMultiRunStore(s => s.startRuns);
  const cancelRuns = useMultiRunStore(s => s.cancelRuns);
  const resetMulti = useMultiRunStore(s => s.reset);
  const config = useSimulationStore(s => s.config);
  const calibrationProfiles = useSimulationStore(s => s.calibrationProfiles);
  const marketData = useSimulationStore(s => s.marketData);
  const [numRuns, setNumRuns] = useState(5);
  const [cityLoading, setCityLoading] = useState(false);
  const [citySteps, setCitySteps] = useState(24);
  const [cityError, setCityError] = useState<string | null>(null);
  const [cityData, setCityData] = useState<{
    steps: number;
    interDAOProposals: number;
    bridges: number;
    daos: Array<{ id: string; name: string; tokenSymbol: string; members: number; proposals: number; approved: number; treasuryFunds: number; tokenPrice: number }>;
  } | null>(null);

  const runCityPreview = useCallback(async () => {
    if (cityLoading) return;
    setCityLoading(true);
    setCityError(null);
    try {
      const res = await fetch('/api/simulation/city', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ steps: citySteps, seed: config.seed ?? 42 }),
      });
      if (res.ok) {
        setCityData(await res.json());
      } else {
        const errBody = await res.json().catch(() => ({})) as { error?: string };
        setCityError(errBody.error ?? `DAOCity preview failed (HTTP ${res.status})`);
      }
    } catch (err) {
      setCityError(err instanceof Error ? err.message : 'Network error running DAOCity preview');
    } finally {
      setCityLoading(false);
    }
  }, [cityLoading, citySteps, config.seed]);
  const { trackEvent } = useAnalytics();

  const handleStart = useCallback(() => {
    if (!calibrationProfiles || !marketData) return;
    startRuns(config, numRuns, calibrationProfiles as Record<string, unknown>, marketData as Record<string, unknown>);
    trackEvent(`${ANALYTICS_EVENTS.MULTI_RUN_STARTED}:${numRuns}`);
  }, [config, numRuns, calibrationProfiles, marketData, startRuns, trackEvent]);

  const progress = totalRuns > 0 ? (completedRuns / totalRuns) * 100 : 0;

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-[var(--sim-text)]">Multi-Run Statistics</h3>
        {stats && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const rows = [
                  'metric,mean,std,ci95Low,ci95High',
                  ...Object.entries(stats).map(([k, s]) =>
                    `${k},${s.mean.toFixed(6)},${s.std.toFixed(6)},${s.ci95Low.toFixed(6)},${s.ci95High.toFixed(6)}`
                  ),
                ];
                const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `multi-run-${config.daoId}-${totalRuns}x.csv`;
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="px-2 py-1 text-xs rounded border border-[var(--sim-border)] hover:border-[var(--sim-accent)] text-[var(--sim-text-muted)] hover:text-[var(--sim-accent)]"
            >
              CSV
            </button>
            <button
              onClick={resetMulti}
              className="px-2 py-1 text-xs rounded bg-[var(--sim-border)] hover:bg-[var(--sim-surface-hover)] text-[var(--sim-text-muted)]"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* Controls */}
      {!running && !stats && (
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-[var(--sim-text-muted)]">Runs:</span>
            {RUN_COUNTS.map(n => (
              <button
                key={n}
                onClick={() => setNumRuns(n)}
                className={`px-2 py-1 text-xs rounded ${
                  numRuns === n
                    ? 'bg-[var(--sim-accent-bold)] text-white'
                    : 'bg-[var(--sim-border)] text-[var(--sim-text-muted)] hover:bg-[var(--sim-surface-hover)]'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
          <button
            onClick={handleStart}
            disabled={!calibrationProfiles}
            className="px-3 py-1.5 text-xs rounded bg-[var(--sim-accent-bold)] hover:bg-[var(--sim-accent-hover)] text-white disabled:opacity-40"
          >
            Run {numRuns}&times;
          </button>
        </div>
      )}

      {/* Error / partial failure notice */}
      {(runError || failedRuns > 0) && (
        <div className="rounded border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
          {failedRuns > 0 ? `${failedRuns} run${failedRuns === 1 ? '' : 's'} failed. ` : ''}
          {runError}
        </div>
      )}

      {/* Progress */}
      {running && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--sim-text-muted)]">
            <span>Running {completedRuns}/{totalRuns}...</span>
            <button
              onClick={cancelRuns}
              className="text-red-400 hover:text-red-300"
            >
              Cancel
            </button>
          </div>
          <div className="h-1.5 bg-[var(--sim-border)] rounded-full overflow-hidden">
            <div
              className="h-full bg-[var(--sim-accent)] transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {/* Results */}
      {stats && (
        <div className="space-y-2">
          <div className="grid grid-cols-1 gap-1.5">
            {Object.entries(stats).map(([label, s]) => (
              <div
                key={label}
                className="flex items-center justify-between px-3 py-1.5 bg-[var(--sim-surface)] border border-[var(--sim-border)] rounded text-xs"
              >
                <span className="text-[var(--sim-text-muted)] w-24">{label}</span>
                <span className="font-mono text-[var(--sim-text)]">
                  {formatStat(s.mean)}
                </span>
                <span className="font-mono text-[var(--sim-text-muted)] text-[10px]">
                  &plusmn;{formatStat(s.std)}
                </span>
                <span className="font-mono text-[10px] text-[var(--sim-accent)]">
                  [{formatStat(s.ci95Low)}, {formatStat(s.ci95High)}]
                </span>
              </div>
            ))}
          </div>

          <div className="text-[10px] text-[var(--sim-text-muted)] text-center">
            {totalRuns} runs, {config.totalSteps} steps each | 95% confidence intervals
          </div>
        </div>
      )}
      {/* Multi-DAO Ecosystem Preview (DAOCity) */}
      <div className="mt-4 pt-4 border-t border-[var(--sim-border)] space-y-2.5">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-xs font-semibold text-[var(--sim-text)]">Multi-DAO Ecosystem (DAOCity)</h4>
            <p className="text-[10px] text-[var(--sim-text-dim)]">3 federated DAOs with bridges &amp; inter-DAO proposals</p>
          </div>
          <div className="flex items-center gap-1.5">
            {[12, 24, 48].map(s => (
              <button
                key={s}
                type="button"
                onClick={() => setCitySteps(s)}
                className={`px-1.5 py-0.5 text-[10px] font-mono rounded ${citySteps === s ? 'bg-[var(--sim-accent-bold)] text-white' : 'bg-[var(--sim-border)] text-[var(--sim-text-muted)]'}`}
              >
                {s}h
              </button>
            ))}
            <button
              type="button"
              onClick={runCityPreview}
              disabled={cityLoading}
              className="px-2.5 py-1 text-xs rounded bg-[var(--sim-border)] hover:bg-[var(--sim-surface-hover)] text-[var(--sim-text)] disabled:opacity-40"
            >
              {cityLoading ? 'Running…' : 'Run 3-DAO City'}
            </button>
            {cityData && (
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([JSON.stringify(cityData, null, 2)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `dao-city-${cityData.steps}h.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="px-2 py-1 text-[10px] font-mono rounded border border-[var(--sim-border)] text-[var(--sim-text-muted)] hover:text-[var(--sim-accent)]"
              >
                JSON
              </button>
            )}
          </div>
        </div>
        {cityError && (
          <div role="alert" className="rounded border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {cityError}
          </div>
        )}
        {cityData && (
          <div className="space-y-2">
            <div className="flex gap-3 text-[10px] font-mono text-[var(--sim-text-muted)]">
              <span>Steps: {cityData.steps}</span>
              <span>Bridges: {cityData.bridges}</span>
              <span>Inter-DAO Proposals: {cityData.interDAOProposals}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {cityData.daos.map(d => (
                <div key={d.id} className="rounded border border-[var(--sim-border)] bg-[var(--sim-surface)] p-2 text-[11px]">
                  <div className="font-semibold text-[var(--sim-text)] truncate">{d.name}</div>
                  <div className="mt-1 font-mono text-[10px] text-[var(--sim-text-muted)] space-y-0.5">
                    <div>Treasury: ${d.treasuryFunds.toLocaleString()} {d.tokenSymbol}</div>
                    <div>Price: ${d.tokenPrice.toFixed(3)} · Members: {d.members}</div>
                    <div>Proposals: {d.approved}/{d.proposals} approved</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}


function formatStat(v: number): string {
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (Math.abs(v) >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  if (Math.abs(v) < 1) return v.toFixed(3);
  return v.toFixed(1);
}
