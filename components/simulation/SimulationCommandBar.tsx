'use client';

import { useState } from 'react';
import { useSimulationStore } from '@/lib/browser/simulation-store';
import { useSimulationKpis } from '@/lib/browser/useSimulationKpis';
import { formatMoney } from '@/lib/ui/format';
import { ExportButton } from './ExportButton';
import { useAnalytics } from '@/components/analytics/AnalyticsProvider';
import { ANALYTICS_EVENTS } from '@/lib/analytics/events';

interface SimulationCommandBarProps {
  onOpenWizard: () => void;
}

export function SimulationCommandBar({ onOpenWizard }: SimulationCommandBarProps) {
  const status = useSimulationStore(s => s.status);
  const blackSwan = useSimulationStore(s => s.snapshot?.blackSwan);
  const viewingStep = useSimulationStore(s => s.viewingStep);
  const setViewingStep = useSimulationStore(s => s.setViewingStep);
  const kpis = useSimulationKpis();
  const config = useSimulationStore(s => s.config);
  const start = useSimulationStore(s => s.start);
  const pause = useSimulationStore(s => s.pause);
  const step = useSimulationStore(s => s.step);
  const reset = useSimulationStore(s => s.reset);
  const setSpeed = useSimulationStore(s => s.setSpeed);
  const forkState = useSimulationStore(s => s.forkState);
  const { trackEvent } = useAnalytics();
  const [confirmReset, setConfirmReset] = useState(false);

  const isRunning = status === 'running';
  const canRun = status === 'paused' || status === 'running';
  const currentStep = kpis?.step ?? 0;
  const progressPct = Math.min(100, Math.round((currentStep / Math.max(1, config.totalSteps)) * 100));
  const horizonReached = currentStep >= config.totalSteps && config.totalSteps > 0;
  const activeRuleLabel = config.governanceRule || (config.useRealGovernance ? 'Twin Rule' : 'Majority');

  const handleResetClick = () => {
    if (currentStep > 20 && !confirmReset) {
      setConfirmReset(true);
      setTimeout(() => setConfirmReset(false), 3000);
      return;
    }
    setConfirmReset(false);
    trackEvent(ANALYTICS_EVENTS.SIMULATION_RESET);
    reset();
  };

  return (
    <div
      className="flex min-h-[42px] items-center gap-2 border-b px-3 text-xs"
      style={{
        background: 'rgba(6,4,18,0.94)',
        borderColor: 'rgba(196,144,32,0.22)',
      }}
      data-ui-interactive
    >
      <button
        type="button"
        onClick={() => {
          if (isRunning) pause();
          else {
            trackEvent(ANALYTICS_EVENTS.SIMULATION_STARTED);
            start();
          }
        }}
        disabled={!canRun}
        data-testid="command-play"
        className="flex h-8 min-w-[4.75rem] items-center justify-center gap-1.5 rounded border px-3 font-semibold text-[var(--sim-text-secondary)] disabled:opacity-40"
        style={{ borderColor: isRunning ? 'var(--sim-accent)' : 'var(--sim-border)', background: 'var(--sim-surface)' }}
      >
        <span
          aria-hidden="true"
          className={`inline-block h-1.5 w-1.5 rounded-full ${isRunning ? 'bg-emerald-400 animate-pulse' : 'bg-[var(--sim-text-dim)]'}`}
        />
        {isRunning ? 'Pause' : 'Play'}
      </button>
      <button
        type="button"
        onClick={step}
        disabled={status === 'initializing'}
        data-testid="command-step"
        className="h-8 rounded border px-2.5 text-[var(--sim-text-muted)] hover:text-[var(--sim-accent)] disabled:opacity-40"
        style={{ borderColor: 'var(--sim-border)' }}
      >
        Step
      </button>
      <button
        type="button"
        onClick={handleResetClick}
        data-testid="command-reset"
        className={`h-8 rounded border px-2.5 transition-colors ${
          confirmReset
            ? 'border-amber-500 bg-amber-500/20 text-amber-200 font-semibold'
            : 'text-[var(--sim-text-muted)] hover:text-[var(--sim-accent)]'
        }`}
        style={confirmReset ? undefined : { borderColor: 'var(--sim-border)' }}
        title={confirmReset ? 'Click again to confirm reset' : 'Reset simulation (Shift+R)'}
      >
        {confirmReset ? 'Confirm Reset?' : 'Reset'}
      </button>
      <button
        type="button"
        onClick={forkState}
        disabled={!kpis}
        className="h-8 rounded border px-2.5 text-[var(--sim-text-muted)] hover:text-[var(--sim-accent)] disabled:opacity-40"
        style={{ borderColor: 'var(--sim-border)' }}
      >
        Fork
      </button>
      <button
        type="button"
        onClick={() => { trackEvent(ANALYTICS_EVENTS.GUIDED_SCENARIO_OPENED); onOpenWizard(); }}
        data-testid="command-presets"
        className="h-8 rounded border px-2.5 text-[var(--sim-text-muted)] hover:text-[var(--sim-accent)]"
        style={{ borderColor: 'var(--sim-border)' }}
      >
        Guided scenario
      </button>

      <div className="mx-1 h-6 w-px bg-[var(--sim-border)] opacity-70" />

      <div className="hidden items-center gap-1.5 text-[var(--sim-text-muted)] md:flex">
        <span className="uppercase tracking-wider text-[10px]">Speed</span>
        <div className="flex items-center gap-0.5">
          {[1, 5, 20, 60].map(spd => (
            <button
              key={spd}
              type="button"
              onClick={() => setSpeed(spd)}
              aria-pressed={config.stepsPerSecond === spd}
              className={`rounded border px-1.5 py-0.5 text-[10px] font-mono transition-colors ${
                config.stepsPerSecond === spd
                  ? 'border-[var(--sim-accent)] bg-[var(--sim-accent-bg)] text-[var(--sim-accent)]'
                  : 'border-[var(--sim-border)] text-[var(--sim-text-muted)] hover:text-[var(--sim-text)]'
              }`}
            >
              {spd}x
            </button>
          ))}
        </div>
        <input
          type="range"
          min={1}
          max={60}
          value={config.stepsPerSecond}
          onChange={e => setSpeed(Number(e.target.value))}
          aria-label="Simulation speed"
          className="w-20"
          style={{ accentColor: 'var(--sim-accent)' }}
        />
      </div>

      {viewingStep !== null && (
        <button
          type="button"
          onClick={() => setViewingStep(null)}
          className="inline-flex items-center gap-1 rounded border border-amber-500/60 bg-amber-500/15 px-2 py-0.5 text-[10px] font-mono font-semibold text-amber-200 hover:bg-amber-500/25"
          title="Return to live simulation state (L)"
        >
          History s{viewingStep} · Return to Live
        </button>
      )}

      {blackSwan?.active && (
        <span
          role="status"
          className="hidden items-center gap-1 rounded border border-rose-500/60 bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-300 lg:inline-flex"
          title={`Active crisis: ${blackSwan.name ?? blackSwan.category ?? 'Black Swan'}`}
        >
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-rose-400 animate-ping" />
          CRISIS: {blackSwan.name ?? blackSwan.category ?? 'Black Swan'}
        </span>
      )}

      <div className="ml-auto flex min-w-0 items-center gap-2 text-[11px] text-[var(--sim-text-muted)]">
        <span className="hidden rounded border px-2 py-1 text-[10px] font-mono capitalize 2xl:inline" style={{ borderColor: 'var(--sim-border)' }}>
          {config.daoId || 'generic'} · {activeRuleLabel}
        </span>
        <span
          className={`hidden items-center gap-1.5 rounded border px-2 py-1 tabular-nums sm:inline-flex ${
            horizonReached ? 'border-emerald-500/60 text-emerald-300' : ''
          }`}
          style={horizonReached ? undefined : { borderColor: 'var(--sim-border)' }}
          title={`Step ${currentStep} of ${config.totalSteps} (${progressPct}%)`}
        >
          <span>{horizonReached ? `s${currentStep} Done` : `s${currentStep}`}</span>
          <span className="h-1 w-10 overflow-hidden rounded-full bg-[var(--sim-border)]">
            <span className={`block h-full ${horizonReached ? 'bg-emerald-400' : 'bg-[var(--sim-accent)]'}`} style={{ width: `${progressPct}%` }} />
          </span>
        </span>
        <span className="hidden rounded border px-2 py-1 tabular-nums lg:inline" style={{ borderColor: 'var(--sim-border)' }}>
          Token ${kpis?.tokenPrice?.toFixed(2) ?? '--'}
        </span>
        <span className="hidden rounded border px-2 py-1 tabular-nums xl:inline" style={{ borderColor: 'var(--sim-border)' }}>
          Treasury {formatMoney(kpis?.treasuryFunds)}
        </span>
        <ExportButton />
      </div>
    </div>
  );
}
