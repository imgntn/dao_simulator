'use client';

import { useEffect, useRef } from 'react';
import { useSimulationStore } from '@/lib/browser/simulation-store';
import { useSimulationKpis } from '@/lib/browser/useSimulationKpis';
import { formatPct, formatSigned } from '@/lib/ui/format';
import { useAnalytics } from '@/components/analytics/AnalyticsProvider';
import { ANALYTICS_EVENTS } from '@/lib/analytics/events';

export function OutcomeSummary() {
  const kpis = useSimulationKpis();
  const config = useSimulationStore(s => s.config);
  const { trackEvent } = useAnalytics();
  const tracked = useRef(false);

  useEffect(() => {
    if (!kpis || tracked.current) return;
    tracked.current = true;
    trackEvent(ANALYTICS_EVENTS.OUTCOME_SUMMARY_VIEWED);
  }, [kpis, trackEvent]);

  if (!kpis) {
    return (
      <div className="p-3 text-xs text-[var(--sim-text-muted)]">
        Choose a guided scenario and run it to see the first outcome summary.
      </div>
    );
  }

  return (
    <div className="space-y-3 p-3" data-testid="outcome-summary" role="status" aria-live="polite">
      <div className="rounded border p-3" style={{ borderColor: 'var(--sim-accent)', background: 'rgba(64,232,255,0.06)' }}>
        <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--sim-accent)]">First read</div>
        <p className="mt-1 text-sm font-semibold text-[var(--sim-text-secondary)]">{kpis.signal}</p>
        <p className="mt-1 text-[11px] leading-relaxed text-[var(--sim-text-muted)]">
          This is an exploratory model readout, not a forecast. Compare a second scenario before drawing a conclusion.
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-2 text-[11px]">
        <div className="rounded border p-2" style={{ borderColor: 'var(--sim-border)' }} title="Share of eligible DAO members actively voting on proposals (higher = healthier governance)">
          <dt className="text-[var(--sim-text-muted)]">Participation <span className="opacity-60 cursor-help">(?)</span></dt>
          <dd className="mt-1 font-semibold text-[var(--sim-text-secondary)]">{formatPct(kpis.avgParticipationRate, 1)} <span className="text-[var(--sim-accent)]">({formatSigned(kpis.participationDelta * 100)} pts)</span></dd>
        </div>
        <div className="rounded border p-2" style={{ borderColor: 'var(--sim-border)' }} title="Gini concentration index: 0% = perfectly equal voting power, 100% = one whale holds all tokens (lower = more decentralized)">
          <dt className="text-[var(--sim-text-muted)]">Inequality (Gini) <span className="opacity-60 cursor-help">(?)</span></dt>
          <dd className="mt-1 font-semibold text-[var(--sim-text-secondary)]">{formatPct(kpis.gini, 1)} <span className="text-[var(--sim-accent)]">({formatSigned(kpis.inequalityDelta * 100)} pts)</span></dd>
        </div>
        <div className="rounded border p-2" style={{ borderColor: 'var(--sim-border)' }} title="Liquid DAO treasury reserves available for approved proposals, staking yield, and buybacks">
          <dt className="text-[var(--sim-text-muted)]">Treasury <span className="opacity-60 cursor-help">(?)</span></dt>
          <dd className="mt-1 font-semibold text-[var(--sim-text-secondary)]">${Math.round(kpis.treasuryFunds).toLocaleString()} <span className="text-[var(--sim-accent)]">({formatSigned(kpis.treasuryDelta, 0)})</span></dd>
        </div>
        <div className="rounded border p-2" style={{ borderColor: 'var(--sim-border)' }}>
          <dt className="text-[var(--sim-text-muted)]">Run</dt>
          <dd className="mt-1 font-semibold text-[var(--sim-text-secondary)]">{config.daoId} · step {kpis.step}</dd>
        </div>
      </dl>

      <p className="text-[11px] leading-relaxed text-[var(--sim-text-muted)]">
        Latest signal: {kpis.latestEvent?.message ?? 'No discrete event is leading the current explanation.'}
      </p>
    </div>
  );
}
