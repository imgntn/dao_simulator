'use client';

import type { ProposalSnapshot } from '@/lib/browser/worker-protocol';

interface ProposalDrawerProps {
  proposals: ProposalSnapshot[];
  memberCount: number;
  onClose: () => void;
}

export function ProposalDrawer({ proposals, memberCount, onClose }: ProposalDrawerProps) {
  const sorted = [...proposals].sort((a, b) => {
    if (a.status === 'open' && b.status !== 'open') return -1;
    if (b.status === 'open' && a.status !== 'open') return 1;
    return b.creationStep - a.creationStep;
  });

  return (
    <aside
      role="region"
      aria-label="Proposal details"
      data-ui-interactive
      className="pointer-events-auto absolute left-3 top-24 bottom-16 z-40 w-72 overflow-y-auto rounded border bg-[#0e0820]/95 p-3 shadow-2xl backdrop-blur-sm"
      style={{ borderColor: 'rgba(196,144,32,0.45)', color: '#e8c050' }}
    >
      <div className="mb-2 flex items-center justify-between border-b border-amber-500/25 pb-2">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#ffe89c]">
            Governance Proposals ({proposals.length})
          </h3>
          <p className="text-[10px] text-amber-200/60">Open &amp; recent tally breakdown</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close proposals drawer"
          className="rounded px-1.5 py-0.5 text-xs text-amber-300/70 hover:text-amber-100"
        >
          &times;
        </button>
      </div>

      {sorted.length === 0 ? (
        <p className="py-6 text-center text-xs text-amber-200/60">No proposals yet.</p>
      ) : (
        <div className="space-y-2.5">
          {sorted.slice(0, 14).map((p) => {
            const totalWeight = p.votesFor + p.votesAgainst;
            const forPct = totalWeight > 0 ? (p.votesFor / totalWeight) * 100 : 0;
            const turnoutPct = memberCount > 0 ? Math.min(100, (p.totalVoters / memberCount) * 100) : 0;
            const statusColor =
              p.status === 'open'
                ? 'text-cyan-300 border-cyan-500/40 bg-cyan-500/10'
                : p.status === 'approved'
                  ? 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10'
                  : 'text-rose-300 border-rose-500/40 bg-rose-500/10';

            return (
              <div
                key={p.id}
                className="rounded border border-amber-500/20 bg-black/35 p-2 text-[11px] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono font-semibold text-amber-100 truncate" title={p.id}>
                    {p.type} #{p.id.slice(0, 6)}
                  </span>
                  <span className={`rounded border px-1.5 py-0.5 text-[9px] font-mono uppercase ${statusColor}`}>
                    {p.status}
                  </span>
                </div>

                <div className="flex justify-between text-[10px] font-mono text-amber-200/70">
                  <span>Step {p.creationStep}</span>
                  <span>Goal ${Math.round(p.fundingGoal).toLocaleString()}</span>
                </div>

                {/* Votes FOR vs AGAINST bar */}
                <div>
                  <div className="flex justify-between text-[9px] font-mono mb-0.5">
                    <span className="text-emerald-300">FOR {forPct.toFixed(0)}%</span>
                    <span className="text-rose-300">AGAINST {(100 - forPct).toFixed(0)}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-rose-500/35">
                    <div
                      className="h-full bg-emerald-400 transition-all"
                      style={{ width: `${forPct}%` }}
                    />
                  </div>
                </div>

                {/* Turnout */}
                <div className="flex items-center justify-between text-[9px] font-mono text-amber-200/65">
                  <span>Turnout: {p.totalVoters}/{memberCount}</span>
                  <span>{turnoutPct.toFixed(0)}%</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
}
