'use client';

import { useState, useCallback } from 'react';
import { useSimulationStore } from '@/lib/browser/simulation-store';
import { TYPE_COLOR_MAP, AGENT_TYPE_INFO } from './agent-taxonomy';

const AGENT_TYPES = [...Object.keys(AGENT_TYPE_INFO), 'sybil_attacker', 'flashloan_attacker'];

const EXTRA_LABELS: Record<string, string> = {
  sybil_attacker: 'Sybil Attacker (Adversarial)',
  flashloan_attacker: 'Flash-Loan Attacker (Adversarial)',
};

export function CustomAgentForm() {
  const injectAgent = useSimulationStore(s => s.injectAgent);
  const injectProposal = useSimulationStore(s => s.injectProposal);
  const status = useSimulationStore(s => s.status);

  const [mode, setMode] = useState<'agent' | 'proposal'>('agent');
  const [type, setType] = useState(AGENT_TYPES[0]);
  const [tokens, setTokens] = useState(1000);
  const [optimism, setOptimism] = useState(0.5);
  const [oppositionBias, setOppositionBias] = useState(0);
  const [name, setName] = useState('');

  // Live proposal injection state
  const [propTitle, setPropTitle] = useState('');
  const [propFunding, setPropFunding] = useState(25000);
  const [propCategory, setPropCategory] = useState('treasury');

  const canInject = status === 'running' || status === 'paused';

  const handleInjectAgent = useCallback(() => {
    if (!canInject) return;
    injectAgent({
      type,
      tokens,
      optimism,
      oppositionBias,
      name: name || undefined,
    });
    setName('');
  }, [type, tokens, optimism, oppositionBias, name, canInject, injectAgent]);

  const handleInjectProposal = useCallback(() => {
    if (!canInject) return;
    injectProposal(
      propTitle.trim() || 'Community Ecosystem Grant',
      propFunding,
      propCategory
    );
    setPropTitle('');
  }, [canInject, injectProposal, propTitle, propFunding, propCategory]);

  return (
    <div className="px-4 pb-3 space-y-2.5">
      {/* Mode switcher: Inject Agent vs Inject Proposal */}
      <div className="grid grid-cols-2 gap-1 rounded bg-[var(--sim-surface)] p-0.5 border border-[var(--sim-border)]">
        <button
          type="button"
          onClick={() => setMode('agent')}
          className={`rounded py-1 text-[11px] font-medium transition-colors ${
            mode === 'agent'
              ? 'bg-[var(--sim-accent-bold)] text-white'
              : 'text-[var(--sim-text-muted)] hover:text-[var(--sim-text)]'
          }`}
        >
          Inject Agent
        </button>
        <button
          type="button"
          onClick={() => setMode('proposal')}
          className={`rounded py-1 text-[11px] font-medium transition-colors ${
            mode === 'proposal'
              ? 'bg-[var(--sim-accent-bold)] text-white'
              : 'text-[var(--sim-text-muted)] hover:text-[var(--sim-text)]'
          }`}
        >
          Inject Proposal
        </button>
      </div>

      {mode === 'agent' ? (
        <>
          <div>
            <label className="block text-[10px] text-[var(--sim-text-muted)] mb-0.5">Type</label>
            <select
              value={type}
              onChange={e => setType(e.target.value)}
              className="w-full bg-[var(--sim-border)] border border-[var(--sim-border-strong)] rounded px-2 py-1 text-xs focus:outline-none"
            >
              {AGENT_TYPES.map(t => (
                <option key={t} value={t}>
                  {EXTRA_LABELS[t] ?? AGENT_TYPE_INFO[t]?.displayName ?? t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] text-[var(--sim-text-muted)] mb-0.5">Name (optional)</label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Custom name..."
              className="w-full bg-[var(--sim-border)] border border-[var(--sim-border-strong)] rounded px-2 py-1 text-xs font-mono focus:outline-none focus:border-[var(--sim-accent-ring)]"
              maxLength={40}
            />
          </div>

          <div>
            <label className="flex justify-between text-[10px] text-[var(--sim-text-muted)] mb-0.5">
              <span>Tokens</span>
              <span className="font-mono">{tokens}</span>
            </label>
            <input
              type="range"
              min={0}
              max={10000}
              step={100}
              value={tokens}
              onChange={e => setTokens(parseInt(e.target.value, 10))}
              className="w-full h-1 bg-[var(--sim-border-strong)] rounded-lg appearance-none cursor-pointer accent-[var(--sim-accent-ring)]"
            />
          </div>

          <div>
            <label className="flex justify-between text-[10px] text-[var(--sim-text-muted)] mb-0.5">
              <span>Optimism</span>
              <span className="font-mono">{optimism.toFixed(2)}</span>
            </label>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={optimism}
              onChange={e => setOptimism(parseFloat(e.target.value))}
              className="w-full h-1 bg-[var(--sim-border-strong)] rounded-lg appearance-none cursor-pointer accent-[var(--sim-accent-ring)]"
            />
          </div>

          <div>
            <label className="flex justify-between text-[10px] text-[var(--sim-text-muted)] mb-0.5">
              <span>Opposition Bias</span>
              <span className="font-mono">{oppositionBias.toFixed(2)}</span>
            </label>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={oppositionBias}
              onChange={e => setOppositionBias(parseFloat(e.target.value))}
              className="w-full h-1 bg-[var(--sim-border-strong)] rounded-lg appearance-none cursor-pointer accent-[var(--sim-accent-ring)]"
            />
          </div>

          <div className="flex items-center gap-2 py-1">
            <div
              className="w-3 h-3 rounded-full"
              style={{ backgroundColor: TYPE_COLOR_MAP[type] ?? '#ef4444' }}
            />
            <span className="text-xs text-[var(--sim-text-secondary)]">
              {name || EXTRA_LABELS[type] || AGENT_TYPE_INFO[type]?.displayName || type}
            </span>
          </div>

          <button
            type="button"
            onClick={handleInjectAgent}
            disabled={!canInject}
            className="w-full px-3 py-1.5 text-xs rounded bg-[var(--sim-accent-bold)] hover:bg-[var(--sim-accent-hover)] text-white disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Inject Agent
          </button>
        </>
      ) : (
        <>
          <div>
            <label className="block text-[10px] text-[var(--sim-text-muted)] mb-0.5">Proposal Title</label>
            <input
              type="text"
              value={propTitle}
              onChange={e => setPropTitle(e.target.value)}
              placeholder="e.g. Security Audit & Grants Round"
              className="w-full bg-[var(--sim-border)] border border-[var(--sim-border-strong)] rounded px-2 py-1 text-xs focus:outline-none focus:border-[var(--sim-accent-ring)]"
              maxLength={80}
            />
          </div>
          <div>
            <label className="block text-[10px] text-[var(--sim-text-muted)] mb-0.5">Category</label>
            <select
              value={propCategory}
              onChange={e => setPropCategory(e.target.value)}
              className="w-full bg-[var(--sim-border)] border border-[var(--sim-border-strong)] rounded px-2 py-1 text-xs focus:outline-none"
            >
              <option value="treasury">Treasury Allocation</option>
              <option value="governance">Governance Upgrade</option>
              <option value="security">Security &amp; Audit</option>
              <option value="grants">Ecosystem Grants</option>
            </select>
          </div>
          <div>
            <label className="flex justify-between text-[10px] text-[var(--sim-text-muted)] mb-0.5">
              <span>Funding Request</span>
              <span className="font-mono">${propFunding.toLocaleString()}</span>
            </label>
            <input
              type="range"
              min={0}
              max={250000}
              step={5000}
              value={propFunding}
              onChange={e => setPropFunding(parseInt(e.target.value, 10))}
              className="w-full h-1 bg-[var(--sim-border-strong)] rounded-lg appearance-none cursor-pointer accent-[var(--sim-accent-ring)]"
            />
          </div>
          <button
            type="button"
            onClick={handleInjectProposal}
            disabled={!canInject}
            className="w-full px-3 py-1.5 text-xs rounded bg-[var(--sim-accent-bold)] hover:bg-[var(--sim-accent-hover)] text-white disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Submit Live Proposal
          </button>
        </>
      )}

      {!canInject && (
        <div className="text-[10px] text-[var(--sim-text-muted)] text-center">
          Start simulation first
        </div>
      )}
    </div>
  );
}
