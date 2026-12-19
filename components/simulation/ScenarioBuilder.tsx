'use client';

import { useState, useCallback, useMemo } from 'react';
import { useSimulationStore } from '@/lib/browser/simulation-store';
import { useComparisonStore } from '@/lib/browser/comparison-store';
import { useAnalytics } from '@/components/analytics/AnalyticsProvider';
import { ANALYTICS_EVENTS } from '@/lib/analytics/events';

import type { BrowserSimConfig } from '@/lib/browser/worker-protocol';

import { SCENARIO_CATALOG as CURATED_SCENARIOS, mergeScenarioPreset } from '@/lib/browser/scenario-catalog';

const EVENT_CATEGORIES = [
  { value: 'exploit', label: 'Smart Contract Exploit', color: '#ef4444' },
  { value: 'regulatory', label: 'Regulatory Action', color: '#f97316' },
  { value: 'market_crash', label: 'Market Crash', color: '#eab308' },
  { value: 'whale_exit', label: 'Whale Exit', color: '#a855f7' },
  { value: 'defi_contagion', label: 'DeFi Contagion', color: '#ec4899' },
  { value: 'oracle_failure', label: 'Oracle Failure', color: '#06b6d4' },
];

export function ScenarioBuilder() {
  const config = useSimulationStore(s => s.config);
  const updateConfig = useSimulationStore(s => s.updateConfig);
  const injectConfig = useSimulationStore(s => s.injectConfig);
  const reset = useSimulationStore(s => s.reset);
  const applyCurated = useCallback(
    (patch: Partial<BrowserSimConfig>) => {
      const next: BrowserSimConfig = { ...config, ...patch };
      updateConfig(next);
      reset();
    },
    [config, updateConfig, reset]
  );
  const { trackEvent } = useAnalytics();

  const totalSteps = config.totalSteps;
  const events = useMemo(() => config.scheduledBlackSwans ?? [], [config.scheduledBlackSwans]);

  // Add event form state
  const [newStep, setNewStep] = useState(Math.round(totalSteps / 2));
  const [newCategory, setNewCategory] = useState(EVENT_CATEGORIES[0].value);
  const [newSeverity, setNewSeverity] = useState(0.6);

  const addEvent = useCallback(() => {
    const updated = [...events, { step: newStep, category: newCategory, severity: newSeverity }];
    updated.sort((a, b) => a.step - b.step);
    updateConfig({ scheduledBlackSwans: updated, blackSwanEnabled: true });
    trackEvent(`${ANALYTICS_EVENTS.SCENARIO_EVENT_ADDED}:${newCategory}`);
  }, [events, newStep, newCategory, newSeverity, updateConfig, trackEvent]);

  const removeEvent = useCallback(
    (index: number) => {
      const updated = events.filter((_, i) => i !== index);
      updateConfig({ scheduledBlackSwans: updated.length > 0 ? updated : undefined });
    },
    [events, updateConfig]
  );

  const getCategoryInfo = (cat: string) =>
    EVENT_CATEGORIES.find(c => c.value === cat) ?? EVENT_CATEGORIES[0];

  return (
    <div className="px-4 pb-3 space-y-3">
      {/* Curated Governance Scenarios */}
      <div className="space-y-1.5">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--sim-text-dim)]">
          Curated Governance Drills
        </div>
        <div className="grid grid-cols-1 gap-1">
          {CURATED_SCENARIOS.map(sc => (
            <div
              key={sc.id}
              className="rounded border border-[var(--sim-border)] bg-[var(--sim-surface)] hover:border-[var(--sim-accent)] px-2.5 py-1.5 transition-colors flex items-center justify-between gap-2"
            >
              <button
                type="button"
                onClick={() => applyCurated(sc.patch)}
                className="text-left flex-1 min-w-0"
              >
                <div className="text-[11px] font-medium text-[var(--sim-text)]">{sc.label}</div>
                <div className="text-[10px] text-[var(--sim-text-dim)] truncate">{sc.desc}</div>
              </button>
              <button
                type="button"
                onClick={() => {
                  const { primary, baseline } = mergeScenarioPreset(config, sc.patch);
                  updateConfig(primary);
                  reset();
                  useComparisonStore.getState().updateConfig(baseline);
                }}
                title="Load drill and prepare matched-seed Majority baseline in Compare tab"
                className="shrink-0 rounded border border-[var(--sim-border)] px-1.5 py-0.5 text-[9px] font-mono text-[var(--sim-text-muted)] hover:text-[var(--sim-accent)] hover:border-[var(--sim-accent)]"
              >
                vs Base
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Advanced Governance Mechanics & Adaptive RL */}
      <div className="rounded border border-[var(--sim-border)] bg-[var(--sim-surface)] p-2.5 space-y-2 text-[11px]">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--sim-text-dim)]">
          Advanced Mechanics &amp; RL
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[var(--sim-text-muted)]">Voting Mechanism</span>
          <select
            value={config.votingMechanism ?? 'standard'}
            onChange={e => updateConfig({ votingMechanism: e.target.value as BrowserSimConfig['votingMechanism'] })}
            className="rounded border border-[var(--sim-border)] bg-[var(--sim-bg)] px-2 py-0.5 text-[11px] text-[var(--sim-text)]"
          >
            <option value="standard">Standard Rule</option>
            <option value="ranked_choice">Ranked Choice (IRV)</option>
            <option value="futarchy">Futarchy (LMSR Market)</option>
          </select>
        </div>
        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <span className="text-[var(--sim-text-muted)]">Twin Real Governance</span>
          <input
            type="checkbox"
            checked={config.useRealGovernance ?? (config.daoId !== 'generic')}
            onChange={e => updateConfig({ useRealGovernance: e.target.checked })}
          />
        </label>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[var(--sim-text-muted)]">RL Algorithm Tier</span>
          <select
            value={config.rlTier ?? 'tabular'}
            onChange={e => updateConfig({ rlTier: e.target.value as 'tabular' | 'dqn', learningEnabled: true })}
            className="rounded border border-[var(--sim-border)] bg-[var(--sim-bg)] px-2 py-0.5 text-[11px] text-[var(--sim-text)]"
          >
            <option value="tabular">Tier 1-2 Tabular Q</option>
            <option value="dqn">Tier 3 Deep Q-Network (DQN)</option>
          </select>
        </div>
        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <span className="text-[var(--sim-text-muted)]">Adaptive RL Agents (Q-Learning)</span>
          <input
            type="checkbox"
            checked={Boolean(config.learningEnabled)}
            onChange={e => updateConfig({ learningEnabled: e.target.checked })}
          />
        </label>
        <label className="flex items-center justify-between gap-2 cursor-pointer" title="Toggle proposal-creation voting-power snapshots (disable to test flash-loan vulnerability)">
          <span className="text-[var(--sim-text-muted)]">Snapshot Protection (Flash-Loan Defense)</span>
          <input
            type="checkbox"
            checked={config.snapshotProtectionEnabled !== false}
            onChange={e => {
              updateConfig({ snapshotProtectionEnabled: e.target.checked });
              injectConfig({ snapshotProtectionEnabled: e.target.checked });
            }}
          />
        </label>
        <label className="flex items-center justify-between gap-2">
          <span className="text-[var(--sim-text-muted)]">
            Live Voting Activity ({Math.round((config.votingActivity ?? 0.3) * 100)}%)
          </span>
          <input
            type="range"
            min={5}
            max={100}
            step={5}
            value={Math.round((config.votingActivity ?? 0.3) * 100)}
            onChange={e => {
              const val = Number(e.target.value) / 100;
              updateConfig({ votingActivity: val });
              injectConfig({ votingActivity: val });
            }}
          />
        </label>
        <label className="flex items-center justify-between gap-2">
          <span className="text-[var(--sim-text-muted)]">
            Vote Power Cap ({Math.round((config.votePowerCapFraction ?? 0) * 100)}%)
          </span>
          <input
            type="range"
            min={0}
            max={50}
            step={5}
            value={Math.round((config.votePowerCapFraction ?? 0) * 100)}
            onChange={e => updateConfig({ votePowerCapFraction: Number(e.target.value) / 100 })}
            className="w-24 accent-[var(--sim-accent-ring)]"
          />
        </label>
        <label className="flex items-center justify-between gap-2">
          <span className="text-[var(--sim-text-muted)]">
            Delegation Decay ({Math.round((config.delegationDecayPerHop ?? 0) * 100)}%/hop)
          </span>
          <input
            type="range"
            min={0}
            max={50}
            step={5}
            value={Math.round((config.delegationDecayPerHop ?? 0) * 100)}
            onChange={e => updateConfig({ delegationDecayPerHop: Number(e.target.value) / 100 })}
            className="w-24 accent-[var(--sim-accent-ring)]"
          />
        </label>
      </div>

      {/* Timeline visualization */}
      <div className="relative h-8 bg-[var(--sim-surface)] rounded border border-[var(--sim-border)]">
        {/* Step markers */}
        {events.map((evt, i) => {
          const left = (evt.step / totalSteps) * 100;
          const info = getCategoryInfo(evt.category);
          return (
            <button
              key={i}
              onClick={() => removeEvent(i)}
              className="absolute top-1 -translate-x-1/2 group"
              style={{ left: `${left}%` }}
              title={`${info.label} at step ${evt.step} (severity ${evt.severity}) — click to remove`}
            >
              <div
                className="w-3 h-5 rounded-sm group-hover:scale-125 transition-transform"
                style={{ backgroundColor: info.color, opacity: 0.4 + evt.severity * 0.06 }}
              />
            </button>
          );
        })}
        {/* Step labels */}
        <div className="absolute bottom-0 left-1 text-[8px] text-[var(--sim-text-dim)]">0</div>
        <div className="absolute bottom-0 right-1 text-[8px] text-[var(--sim-text-dim)]">{totalSteps}</div>
      </div>

      {/* Add Event Form */}
      <div className="space-y-2">
        <div className="flex gap-2 items-end">
          <div className="flex-1">
            <label className="block text-[10px] text-[var(--sim-text-dim)] mb-0.5">Step</label>
            <input
              type="range"
              min={1}
              max={totalSteps - 1}
              value={newStep}
              onChange={e => setNewStep(parseInt(e.target.value))}
              className="w-full h-1 bg-[var(--sim-border-strong)] rounded-lg appearance-none cursor-pointer accent-[var(--sim-accent-ring)]"
            />
            <div className="text-[9px] text-[var(--sim-text-dim)] text-right font-mono">{newStep}</div>
          </div>
          <div className="flex-1">
            <label className="block text-[10px] text-[var(--sim-text-dim)] mb-0.5">Severity</label>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.1}
              value={newSeverity}
              onChange={e => setNewSeverity(parseFloat(e.target.value))}
              className="w-full h-1 bg-[var(--sim-border-strong)] rounded-lg appearance-none cursor-pointer accent-[var(--sim-accent-ring)]"
            />
            <div className="text-[9px] text-[var(--sim-text-dim)] text-right font-mono">{newSeverity}/10</div>
          </div>
        </div>
        <div className="flex gap-2">
          <select
            value={newCategory}
            onChange={e => setNewCategory(e.target.value)}
            className="flex-1 bg-[var(--sim-border)] border border-[var(--sim-border-strong)] rounded px-2 py-1 text-xs focus:border-[var(--sim-accent-ring)] focus:outline-none"
          >
            {EVENT_CATEGORIES.map(c => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <button
            onClick={addEvent}
            className="px-3 py-1 rounded text-xs font-medium bg-[var(--sim-accent-bold)] hover:bg-[var(--sim-accent-hover)] text-white transition-colors"
          >
            Add
          </button>
        </div>
      </div>

      {/* Event list */}
      {events.length > 0 && (
        <div className="space-y-1">
          {events.map((evt, i) => {
            const info = getCategoryInfo(evt.category);
            return (
              <div
                key={i}
                className="flex items-center gap-2 text-xs text-[var(--sim-text-muted)]"
              >
                <span
                  className="w-2 h-2 rounded-full flex-shrink-0"
                  style={{ backgroundColor: info.color }}
                />
                <span className="font-mono text-[var(--sim-text-dim)]">
                  @{evt.step}
                </span>
                <span className="truncate">{info.label}</span>
                <span className="text-[var(--sim-text-dim)]">
                  sev:{evt.severity}
                </span>
                <button
                  onClick={() => removeEvent(i)}
                  className="ml-auto text-[var(--sim-text-dim)] hover:text-red-400 transition-colors"
                >
                  ✕
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
