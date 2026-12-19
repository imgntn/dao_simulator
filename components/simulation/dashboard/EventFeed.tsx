'use client';

import { useState, useRef, useMemo, useEffect } from 'react';
import { useActiveSnapshot } from '@/lib/browser/useActiveSnapshot';
import { useSimulationStore } from '@/lib/browser/simulation-store';
import type { SimulationEvent } from '@/lib/browser/worker-protocol';
import { PRETEXT_FONTS } from '@/lib/ui/pretext';
import { usePretextText } from '@/lib/ui/usePretextText';

const EVENT_COLORS: Record<string, string> = {
  proposal_created: 'text-blue-400',
  proposal_approved: 'text-green-400',
  proposal_rejected: 'text-red-400',
  proposal_expired: 'text-[var(--sim-text-muted)]',
  vote_cast: 'text-[var(--sim-text-muted)]',
  black_swan: 'text-red-500',
  treasury_change: 'text-yellow-400',
  member_joined: 'text-[var(--sim-accent)]',
  member_left: 'text-orange-400',
  delegation: 'text-purple-400',
  forum_topic: 'text-indigo-400',
  price_change: 'text-amber-400',
  security_alert: 'text-rose-400',
  governance_system: 'text-cyan-400',
};

const EVENT_ICONS: Record<string, string> = {
  proposal_created: '+',
  proposal_approved: 'OK',
  proposal_rejected: 'x',
  proposal_expired: 'o',
  vote_cast: '->',
  black_swan: '!',
  treasury_change: '$',
  price_change: '~',
  security_alert: '!!',
  governance_system: '#',
};

type EventCategory = 'governance' | 'market' | 'social' | 'system';

const CATEGORY_MAP: Record<string, EventCategory> = {
  proposal_created: 'governance',
  proposal_approved: 'governance',
  proposal_rejected: 'governance',
  proposal_expired: 'governance',
  vote_cast: 'governance',
  delegation: 'governance',
  treasury_change: 'market',
  price_change: 'market',
  forum_topic: 'social',
  member_joined: 'social',
  member_left: 'social',
  black_swan: 'system',
  security_alert: 'system',
  governance_system: 'governance',
};

const CATEGORY_COLORS: Record<EventCategory, string> = {
  governance: '#8b5cf6',
  market: '#f59e0b',
  social: '#3b82f6',
  system: '#ef4444',
};

interface Props {
  className?: string;
}

export function EventFeed({ className = '' }: Props) {
  const snapshot = useActiveSnapshot();
  const recentEvents = snapshot?.recentEvents;
  const events = useMemo(() => recentEvents ?? [], [recentEvents]);

  const [activeCategories, setActiveCategories] = useState<Set<EventCategory>>(
    new Set(['governance', 'market', 'social', 'system'])
  );
  const [paused, setPaused] = useState(false);
  const [aiDispatch, setAiDispatch] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [ollamaOnline, setOllamaOnline] = useState<boolean | null>(null);
  const [autoDispatch, setAutoDispatch] = useState(false);
  const lastAutoDispatchStep = useRef(0);

  useEffect(() => {
    let active = true;
    fetch('/api/llm/narrate')
      .then(r => r.json())
      .then((d: { available?: boolean }) => {
        if (active) setOllamaOnline(Boolean(d.available));
      })
      .catch(() => {
        if (active) setOllamaOnline(false);
      });
    return () => { active = false; };
  }, []);

  const requestAiDispatch = async () => {
    const state = useSimulationStore.getState();
    const snap = state.snapshot;
    if (!snap || aiLoading) return;
    setAiLoading(true);
    try {
      const res = await fetch('/api/llm/narrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          daoId: state.config.daoId,
          governanceRule: state.config.governanceRule,
          step: snap.step,
          treasuryFunds: snap.treasuryFunds,
          tokenPrice: snap.tokenPrice,
          gini: snap.gini,
          events: snap.recentEvents.slice(-10),
        }),
      });
      const data = (await res.json()) as { available?: boolean; dispatch?: string; reason?: string };
      if (data.available && data.dispatch) {
        setAiDispatch(data.dispatch);
      } else {
        setAiDispatch(data.reason || 'Local Ollama narrator offline');
      }
    } catch {
      setAiDispatch('Could not reach /api/llm/narrate');
    } finally {
      setAiLoading(false);
    }
  };
  const frozenEvents = useRef<SimulationEvent[]>([]);

  useEffect(() => {
    if (!paused) {
      frozenEvents.current = events;
    }
  }, [events, paused]);

  const displayEvents = paused ? frozenEvents.current : events;

  useEffect(() => {
    if (!autoDispatch || !ollamaOnline || !snapshot) return;
    if (snapshot.step > 0 && snapshot.step - lastAutoDispatchStep.current >= 25) {
      lastAutoDispatchStep.current = snapshot.step;
      void requestAiDispatch();
    }
  });

  const filtered = useMemo(() => {
    return displayEvents
      .filter(evt => {
        const cat = CATEGORY_MAP[evt.type];
        return cat ? activeCategories.has(cat) : true;
      })
      .slice(-12);
  }, [displayEvents, activeCategories]);

  const categoryCounts = useMemo(() => {
    const counts: Record<EventCategory, number> = { governance: 0, market: 0, social: 0, system: 0 };
    for (const ev of events) {
      const cat = CATEGORY_MAP[ev.type] ?? 'system';
      counts[cat] += 1;
    }
    return counts;
  }, [events]);

  const toggleCategory = (cat: EventCategory) => {
    setActiveCategories(prev => {
      const next = new Set(prev);
      if (next.has(cat)) {
        if (next.size > 1) next.delete(cat);
      } else {
        next.add(cat);
      }
      return next;
    });
  };

  if (events.length === 0 && !paused) return null;

  return (
    <div className={`bg-[var(--sim-bg)]/80 backdrop-blur-sm border-t border-[var(--sim-border)] p-3 ${className}`}>
      <div className="flex items-center gap-1.5 mb-2">
        {(Object.keys(CATEGORY_COLORS) as EventCategory[]).map(cat => (
          <button
            key={cat}
            onClick={() => toggleCategory(cat)}
            aria-pressed={activeCategories.has(cat)}
            className={`px-3 py-1.5 rounded-full text-[10px] font-medium uppercase tracking-wider transition-all border ${
              activeCategories.has(cat)
                ? 'opacity-100'
                : 'opacity-40'
            }`}
            style={{
              borderColor: CATEGORY_COLORS[cat],
              color: CATEGORY_COLORS[cat],
              backgroundColor: activeCategories.has(cat) ? `${CATEGORY_COLORS[cat]}20` : 'transparent',
            }}
          >
            {cat} <span className="ml-0.5 opacity-75">{categoryCounts[cat]}</span>
          </button>
        ))}
        <div className="flex-1" />
        {ollamaOnline && (
          <label className="flex items-center gap-1 text-[10px] font-mono text-purple-300/80 cursor-pointer" title="Automatically generate AI Dispatch every 25 steps">
            <input
              type="checkbox"
              checked={autoDispatch}
              onChange={e => setAutoDispatch(e.target.checked)}
              className="rounded"
            />
            Auto
          </label>
        )}
        <button
          type="button"
          onClick={requestAiDispatch}
          disabled={aiLoading}
          title="Summarize recent events with local Ollama AI Reporter"
          className="px-2 py-0.5 rounded text-[10px] font-mono uppercase transition-colors border border-purple-500/40 text-purple-300 hover:bg-purple-500/20 disabled:opacity-40"
        >
          <span className={`inline-block w-1.5 h-1.5 rounded-full mr-1 ${ollamaOnline ? 'bg-emerald-400' : 'bg-zinc-500'}`} />{aiLoading ? '…' : 'AI Dispatch'}
        </button>
        <button
          onClick={() => setPaused(!paused)}
          className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase transition-colors ${
            paused
              ? 'bg-amber-600/30 text-amber-300 border border-amber-600/50'
              : 'text-[var(--sim-text-muted)] hover:text-[var(--sim-text-secondary)] border border-transparent'
          }`}
        >
          {paused ? 'Frozen' : 'Pause'}
        </button>
      </div>

      {aiDispatch && (
        <div className="mb-2 rounded border border-purple-500/30 bg-purple-950/30 px-2.5 py-1.5 text-[11px] leading-snug text-purple-200 flex items-start justify-between gap-2">
          <span>{aiDispatch}</span>
          <button
            type="button"
            onClick={() => setAiDispatch(null)}
            className="text-purple-400 hover:text-purple-200 text-xs shrink-0"
            aria-label="Dismiss AI dispatch"
          >
            &times;
          </button>
        </div>
      )}

      <div
        className="max-h-[200px] overflow-y-auto"
        style={{ maskImage: 'linear-gradient(to bottom, transparent 0%, black 8px, black calc(100% - 8px), transparent 100%)' }}
      >
        {filtered.length === 0 ? (
          <div className="py-4 text-center text-xs text-[var(--sim-text-muted)] space-y-1.5">
            <div>No events match the selected categories.</div>
            <button
              type="button"
              onClick={() => setActiveCategories(new Set(['governance', 'market', 'social', 'system']))}
              className="rounded border border-[var(--sim-border)] px-2.5 py-0.5 text-[10px] text-[var(--sim-accent)] hover:border-[var(--sim-accent)]"
            >
              Show All Categories
            </button>
          </div>
        ) : (
          <div className="space-y-0.5">
            {filtered.map((evt, i) => (
              <button
                type="button"
                key={`${evt.step}-${evt.type}-${i}`}
                onClick={() => useSimulationStore.getState().setViewingStep(evt.step)}
                title={`Inspect step ${evt.step}`}
                className="w-full text-left flex items-start gap-2 text-xs leading-relaxed rounded px-1 py-0.5 cursor-pointer hover:bg-white/5 transition-colors"
              >
                <span className="font-mono text-[var(--sim-text-dim)] min-w-[3ch] text-right">{evt.step}</span>
                <span className={`${EVENT_COLORS[evt.type] ?? 'text-[var(--sim-text-muted)]'} min-w-[1ch]`}>
                  {EVENT_ICONS[evt.type] ?? '.'}
                </span>
                <EventMessage text={evt.message} />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function EventMessage({ text }: { text: string }) {
  const { ref, displayText, ready, truncated } = usePretextText<HTMLSpanElement>({
    text,
    font: PRETEXT_FONTS.simSans12,
    lineHeight: 18,
    maxLines: 2,
  });

  return (
    <span
      ref={ref}
      className={`block min-w-0 flex-1 text-[var(--sim-text-muted)] ${ready ? '' : 'truncate'}`}
      style={ready ? { whiteSpace: 'pre-line' } : undefined}
      title={truncated ? text : undefined}
    >
      {displayText}
    </span>
  );
}
