'use client';

import { useState, useRef, useEffect } from 'react';
import type { SimMode } from '@/components/simulation/panels/panel-registry';
import { useLayoutStore } from '@/lib/browser/layout-store';
import { useAnalytics } from '@/components/analytics/AnalyticsProvider';
import { ANALYTICS_EVENTS } from '@/lib/analytics/events';

// Re-export for backwards compat
export type SimTab = SimMode;

interface TabBarProps {
  activeTab: SimTab;
  onTabChange: (tab: SimTab) => void;
}

const primaryTabs: { id: SimTab; label: string; glyph: string }[] = [
  { id: 'interactive', label: 'Explore · Sanctum', glyph: '◈' },
  { id: 'research', label: 'Evidence', glyph: '⊛' },
];

const analysisTabs: { id: SimTab; label: string; glyph: string; desc: string }[] = [
  { id: 'compare', label: 'Compare', glyph: '⊕', desc: 'Side-by-side paired rules' },
  { id: 'branch', label: 'Branch', glyph: '⋈', desc: 'Counterfactual what-if fork' },
  { id: 'multirun', label: 'Multi-Run', glyph: '⟳', desc: 'Monte Carlo 95% CI batch' },
];

export function TabBar({ activeTab, onTabChange }: TabBarProps) {
  const setMode = useLayoutStore(s => s.setMode);
  const { trackEvent } = useAnalytics();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const activeAnalysis = analysisTabs.find(t => t.id === activeTab);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const handleTabChange = (tab: SimTab) => {
    setMenuOpen(false);
    onTabChange(tab);
    setMode(tab);
    trackEvent(`${ANALYTICS_EVENTS.TAB_CHANGED}:${tab}`);
  };

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const nextIdx = e.key === 'ArrowRight'
      ? (idx + 1) % primaryTabs.length
      : (idx - 1 + primaryTabs.length) % primaryTabs.length;
    handleTabChange(primaryTabs[nextIdx].id);
  };

  return (
    <div className="flex px-3 overflow-x-auto scrollbar-none -mb-px" role="tablist">
      {primaryTabs.map((tab, idx) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            role="tab"
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            onClick={() => handleTabChange(tab.id)}
            onKeyDown={e => handleTabKeyDown(e, idx)}
            className="relative px-3.5 py-2.5 text-sm font-medium transition-all whitespace-nowrap flex-shrink-0 flex items-center gap-1.5"
            style={{
              color: isActive ? 'var(--mucha-gold-lt, #E8C050)' : 'var(--sim-text-muted)',
              textShadow: isActive ? '0 0 10px rgba(196,144,32,0.5)' : 'none',
              letterSpacing: isActive ? '0.03em' : '0',
            }}
          >
            <span aria-hidden="true" style={{ fontSize: '0.7em', opacity: isActive ? 1 : 0.45 }}>
              {tab.glyph}
            </span>
            {tab.label}
            {isActive && (
              <span
                className="absolute bottom-0 left-2 right-2"
                style={{
                  height: '1.5px',
                  background: 'linear-gradient(to right, transparent, var(--mucha-gold, #C49020) 30%, var(--mucha-gold-lt, #E8C050) 50%, var(--mucha-gold, #C49020) 70%, transparent)',
                  borderRadius: '1px',
                }}
              />
            )}
          </button>
        );
      })}

      {/* Controlled Analysis Tools dropdown */}
      <div ref={menuRef} className="relative flex-shrink-0">
        <button
          type="button"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          onClick={() => setMenuOpen(o => !o)}
          className="relative px-3.5 py-2.5 text-sm font-medium transition-all whitespace-nowrap flex items-center gap-1.5"
          style={{
            color: activeAnalysis ? 'var(--mucha-gold-lt, #E8C050)' : 'var(--sim-text-muted)',
          }}
        >
          {activeAnalysis ? (
            <>
              <span aria-hidden="true" style={{ fontSize: '0.75em' }}>{activeAnalysis.glyph}</span>
              <span>{activeAnalysis.label}</span>
            </>
          ) : (
            <span>Analysis tools</span>
          )}
          <span className="text-[10px] opacity-70" aria-hidden="true">▾</span>
          {activeAnalysis && (
            <span
              className="absolute bottom-0 left-2 right-2"
              style={{
                height: '1.5px',
                background: 'linear-gradient(to right, transparent, var(--mucha-gold, #C49020) 30%, var(--mucha-gold-lt, #E8C050) 50%, var(--mucha-gold, #C49020) 70%, transparent)',
                borderRadius: '1px',
              }}
            />
          )}
        </button>

        {menuOpen && (
          <div
            role="menu"
            className="absolute z-50 left-0 top-full min-w-52 rounded-b border border-[var(--sim-border)] bg-[var(--sim-surface)] shadow-xl p-1"
          >
            {analysisTabs.map(tab => (
              <button
                key={tab.id}
                role="menuitemradio"
                aria-checked={activeTab === tab.id}
                onClick={() => handleTabChange(tab.id)}
                className="w-full text-left rounded px-3 py-2 text-sm hover:bg-[var(--sim-surface-hover)] flex flex-col"
                style={{ color: activeTab === tab.id ? 'var(--mucha-gold-lt, #E8C050)' : 'var(--sim-text)' }}
              >
                <span className="font-medium">
                  <span className="mr-2" aria-hidden="true">{tab.glyph}</span>
                  {tab.label}
                </span>
                <span className="text-[10px] text-[var(--sim-text-dim)] pl-5">{tab.desc}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
