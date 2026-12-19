'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useActiveSnapshot } from '@/lib/browser/useActiveSnapshot';
import { ControlPanel } from './ControlPanel';
import { MetricsDashboard } from './dashboard/MetricsDashboard';
import { EventFeed } from './dashboard/EventFeed';
import { CollapsiblePanel } from './panels/CollapsiblePanel';
import { ThemeToggle } from './ThemeToggle';
import { ShareButton } from './ShareButton';
import { FeedbackButton } from './FeedbackForm';
import type { AgentSnapshot, ProposalSnapshot } from '@/lib/browser/worker-protocol';

type MobileTab = 'overview' | 'metrics' | 'events' | 'controls';

function formatNum(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n.toFixed(0)}`;
}

function AgentSummary({ agents }: { agents: AgentSnapshot[] }) {
  const typeCounts = new Map<string, number>();
  for (const a of agents) {
    typeCounts.set(a.type, (typeCounts.get(a.type) ?? 0) + 1);
  }
  const sorted = [...typeCounts.entries()].sort((a, b) => b[1] - a[1]);

  return (
    <div className="grid grid-cols-2 gap-1.5">
      {sorted.map(([type, count]) => (
        <div key={type} className="flex items-center justify-between rounded-lg bg-[var(--sim-surface)] px-2.5 py-1.5 text-xs">
          <span className="text-[var(--sim-text-secondary)] truncate">{type}</span>
          <span className="font-mono font-semibold text-[var(--sim-text)] ml-2">{count}</span>
        </div>
      ))}
    </div>
  );
}

function StatCard({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="rounded-lg border border-[var(--sim-border)] bg-[var(--sim-surface)] px-2.5 py-2 text-center">
      <div className="text-[10px] uppercase tracking-wider text-[var(--sim-text-dim)]">{label}</div>
      <div className={`text-sm font-mono font-semibold ${color ?? 'text-[var(--sim-text)]'}`}>{value}</div>
    </div>
  );
}

function ProposalRow({ proposal }: { proposal: ProposalSnapshot }) {
  return (
    <div className="flex items-center justify-between rounded border border-[var(--sim-border)] bg-[var(--sim-surface)] px-2.5 py-1.5 text-xs">
      <div className="min-w-0 truncate">
        <span className="font-mono text-[var(--sim-text)]">{proposal.type}</span>
        <span className="ml-2 text-[10px] text-[var(--sim-text-dim)]">#{proposal.id.slice(0, 6)}</span>
      </div>
      <span className="ml-2 font-mono text-[10px] uppercase text-[var(--sim-accent)]">{proposal.status}</span>
    </div>
  );
}

interface MobileSimViewProps {
  onOpenWizard?: () => void;
}

export function MobileSimView({ onOpenWizard }: MobileSimViewProps = {}) {
  const snapshot = useActiveSnapshot();
  const pathname = usePathname();
  const locale = pathname?.split('/')[1] || 'en';
  const [tab, setTab] = useState<MobileTab>('overview');

  return (
    <div data-sim-root className="flex flex-col min-h-screen bg-[var(--sim-bg)] text-[var(--sim-text)] pb-14">
      {/* Top bar */}
      <div className="sticky top-0 z-20 flex items-center justify-between border-b border-[var(--sim-border)] bg-[var(--sim-bg)] px-3 py-2">
        <div className="flex items-center gap-2">
          <Link href={`/${locale}`} className="text-xs font-medium text-[var(--sim-text-muted)] hover:text-[var(--sim-accent)]">
            ← Home
          </Link>
          <span className="text-sm font-semibold text-[var(--sim-text)]">Sanctum</span>
          <Link href={`/${locale}/health`} className="text-[11px] text-[var(--sim-text-muted)] hover:text-[var(--sim-accent)]">
            Twins
          </Link>
        </div>
        <div className="flex items-center gap-1.5">
          {onOpenWizard && (
            <button
              type="button"
              onClick={onOpenWizard}
              className="rounded border border-[var(--sim-border)] bg-[var(--sim-surface)] px-2 py-1 text-[11px] font-medium text-[var(--sim-text-secondary)]"
            >
              Presets
            </button>
          )}
          <ThemeToggle />
          <ShareButton />
          <FeedbackButton />
        </div>
      </div>

      {/* Tabbed content */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
        {tab === 'overview' && (
          <>
            <ControlPanel showTransport />
            {snapshot && (
              <div className="grid grid-cols-3 gap-2">
                <StatCard label="Step" value={String(snapshot.step)} />
                <StatCard label="Members" value={String(snapshot.agents.length)} />
                <StatCard label="Proposals" value={String(snapshot.proposals.length)} />
                <StatCard label="Treasury" value={formatNum(snapshot.treasuryFunds)} />
                <StatCard
                  label="Token"
                  value={`$${snapshot.tokenPrice.toFixed(3)}`}
                  color={snapshot.tokenPrice >= 1 ? 'text-green-400' : 'text-red-400'}
                />
                <StatCard label="Open" value={String(snapshot.openProposalCount)} />
              </div>
            )}
            {snapshot && snapshot.proposals.length > 0 && (
              <CollapsiblePanel id="mobile-proposals" title="Proposals">
                <div className="space-y-1.5">
                  {[...snapshot.proposals]
                    .sort((a, b) => {
                      if (a.status === 'open' && b.status !== 'open') return -1;
                      if (b.status === 'open' && a.status !== 'open') return 1;
                      return b.creationStep - a.creationStep;
                    })
                    .slice(0, 8)
                    .map(p => (
                      <ProposalRow key={p.id} proposal={p} />
                    ))}
                </div>
              </CollapsiblePanel>
            )}
            {snapshot && (
              <CollapsiblePanel id="mobile-agents" title={`Agents (${snapshot.agents.length})`}>
                <AgentSummary agents={snapshot.agents} />
              </CollapsiblePanel>
            )}
          </>
        )}

        {tab === 'metrics' && (
          <div className="metrics-grid-container">
            <MetricsDashboard />
          </div>
        )}

        {tab === 'events' && <EventFeed />}

        {tab === 'controls' && <ControlPanel showTransport />}
      </div>

      {/* Sticky 4-tab bottom navigation */}
      <nav
        aria-label="Mobile simulator navigation"
        className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-4 border-t border-[var(--sim-border)] bg-[var(--sim-surface)]/95 backdrop-blur-sm"
      >
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'metrics', label: 'Metrics' },
            { id: 'events', label: 'Events' },
            { id: 'controls', label: 'Controls' },
          ] as Array<{ id: MobileTab; label: string }>
        ).map(item => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            aria-current={tab === item.id ? 'page' : undefined}
            className={`py-2.5 text-xs font-medium transition-colors ${
              tab === item.id
                ? 'text-[var(--sim-accent)] border-t-2 border-[var(--sim-accent)]'
                : 'text-[var(--sim-text-muted)]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
