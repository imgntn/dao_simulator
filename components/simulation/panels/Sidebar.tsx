'use client';

import { useRef, useState, type ReactNode } from 'react';
import { useLayoutStore } from '@/lib/browser/layout-store';
import { usePanelDragDrop } from './usePanelDragDrop';
import { PanelMenu } from './PanelMenu';

interface SidebarProps {
  /** Map of panel IDs to their rendered content */
  panelContent: Record<string, ReactNode>;
}

type SidebarDrawer = 'all' | 'controls' | 'metrics' | 'inspect' | 'scenarios';

const DRAWER_PANELS: Record<SidebarDrawer, string[] | null> = {
  all: null,
  controls: ['transport', 'floor-nav'],
  metrics: ['metrics-dashboard', 'voting-heatmap', 'metric-alerts'],
  inspect: ['explainability', 'delegation-graph', 'event-feed', 'agent-guide'],
  scenarios: ['scenario-builder', 'custom-agent'],
};

const DRAWER_TABS: Array<{ id: SidebarDrawer; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'controls', label: 'Controls' },
  { id: 'metrics', label: 'Metrics' },
  { id: 'inspect', label: 'Inspect' },
  { id: 'scenarios', label: 'Scenarios' },
];

export function Sidebar({ panelContent }: SidebarProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [drawer, setDrawer] = useState<SidebarDrawer>('all');
  const panelOrder = useLayoutStore(s => s.panelOrder);
  const panelVisible = useLayoutStore(s => s.panelVisible);
  const sidebarOpen = useLayoutStore(s => s.sidebarOpen);
  const draggedPanel = useLayoutStore(s => s.draggedPanel);
  const setPanelOrder = useLayoutStore(s => s.setPanelOrder);
  const { onDragStart } = usePanelDragDrop(containerRef);

  if (!sidebarOpen) return null;

  const allowedIds = DRAWER_PANELS[drawer];
  const visiblePanels = panelOrder.filter(
    id =>
      panelVisible[id] !== false &&
      panelContent[id] &&
      (!allowedIds || allowedIds.includes(id))
  );

  const movePanel = (id: string, delta: -1 | 1) => {
    const idx = panelOrder.indexOf(id);
    if (idx < 0) return;
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= panelOrder.length) return;
    const next = [...panelOrder];
    const [item] = next.splice(idx, 1);
    next.splice(nextIdx, 0, item);
    setPanelOrder(next);
  };

  return (
    <div className="flex flex-col border-l border-[var(--sim-border)] overflow-hidden flex-1">
      {/* Sidebar header + streamlined 4-drawer filter */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-[var(--sim-border)] bg-[var(--sim-bg)]">
        <div className="flex items-center gap-1" role="tablist" aria-label="Sidebar drawers">
          {DRAWER_TABS.map(tab => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={drawer === tab.id}
              onClick={() => setDrawer(tab.id)}
              className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                drawer === tab.id
                  ? 'bg-[var(--sim-accent-bg)] text-[var(--sim-accent)]'
                  : 'text-[var(--sim-text-dim)] hover:text-[var(--sim-text)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <PanelMenu />
      </div>

      {/* Scrollable panel container */}
      <div ref={containerRef} className="flex-1 overflow-y-auto overflow-x-hidden">
        {visiblePanels.map((id, visIdx) => (
          <div
            key={id}
            data-panel-id={id}
            className={`group relative ${draggedPanel === id ? 'opacity-40' : ''}`}
          >
            <div className="absolute right-2 top-1.5 z-10 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
              <button
                type="button"
                onClick={() => movePanel(id, -1)}
                disabled={visIdx === 0}
                aria-label={`Move ${id} panel up`}
                title="Move panel up"
                className="rounded px-1 text-[10px] text-[var(--sim-text-dim)] hover:text-[var(--sim-accent)] disabled:opacity-25"
              >
                ↑
              </button>
              <button
                type="button"
                onClick={() => movePanel(id, 1)}
                disabled={visIdx === visiblePanels.length - 1}
                aria-label={`Move ${id} panel down`}
                title="Move panel down"
                className="rounded px-1 text-[10px] text-[var(--sim-text-dim)] hover:text-[var(--sim-accent)] disabled:opacity-25"
              >
                ↓
              </button>
              <button
                type="button"
                onPointerDown={e => onDragStart(id, e)}
                aria-label={`Drag to reorder ${id} panel`}
                title="Drag to reorder"
                className="cursor-grab active:cursor-grabbing rounded px-1 text-[10px] text-[var(--sim-text-dim)] hover:text-[var(--sim-accent)]"
              >
                ⋮⋮
              </button>
            </div>
            {panelContent[id]}
          </div>
        ))}
      </div>
    </div>
  );
}
