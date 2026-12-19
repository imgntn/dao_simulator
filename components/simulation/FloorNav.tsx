'use client';

import { useSimulationStore } from '@/lib/browser/simulation-store';
import { FLOORS } from './agent-taxonomy';

export function FloorNav() {
  const setTargetFloor = useSimulationStore(s => s.setTargetFloor);
  const targetFloor = useSimulationStore(s => s.targetFloor);

  return (
    <div className="flex flex-wrap items-center gap-1 px-4 py-2 border-b border-[var(--sim-border)]" role="group" aria-label="Sanctum Hall Navigation">
      <span className="text-[10px] text-[var(--sim-text-dim)] uppercase tracking-wider self-center mr-1">
        Hall
      </span>
      <button
        type="button"
        onClick={() => setTargetFloor('all')}
        aria-pressed={!targetFloor || targetFloor === 'all'}
        aria-label="Reset view to all halls (0)"
        title="0: Reset view to full Sanctum"
        className={`px-2 py-1 rounded text-[10px] font-mono font-medium transition-all border ${
          !targetFloor || targetFloor === 'all'
            ? 'border-[var(--sim-accent)] bg-[var(--sim-accent-bg)] text-[var(--sim-accent)]'
            : 'border-transparent text-[var(--sim-text-muted)] hover:text-[var(--sim-text)]'
        }`}
      >
        0 · All
      </button>
      {FLOORS.map((floor, index) => {
        const isActive = targetFloor === floor.id;
        return (
          <button
            key={floor.id}
            type="button"
            onClick={() => setTargetFloor(floor.id)}
            aria-pressed={isActive}
            aria-label={`Hall ${index + 1}: ${floor.name}`}
            className={`px-2 py-1 rounded text-[10px] font-mono font-medium transition-all border ${
              isActive ? 'opacity-100 shadow-sm' : 'opacity-70 hover:opacity-100 border-transparent'
            }`}
            style={{
              backgroundColor: `${floor.color}${isActive ? '35' : '18'}`,
              color: floor.color,
              borderColor: isActive ? floor.color : 'transparent',
            }}
            title={`${index + 1}: ${floor.name}`}
          >
            {index + 1} · {floor.name.split(' ')[0]}
          </button>
        );
      })}
    </div>
  );
}
