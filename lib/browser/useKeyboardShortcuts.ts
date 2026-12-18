'use client';

import { useEffect } from 'react';
import { useSimulationStore } from './simulation-store';

export interface ShortcutCallbacks {
  onToggleHelp?: () => void;
  onToggleExport?: () => void;
  onNavigateHall?: (hallIndex: number) => void;
  onEscape?: () => void;
}

const HALL_IDS = ['market', 'governance', 'workshop', 'council', 'observatory'];

/**
 * Keyboard shortcuts for the simulation page.
 * Skips interactive form controls and respects focused buttons/links on Space.
 */
export function useKeyboardShortcuts(callbacks: ShortcutCallbacks = {}) {
  const start = useSimulationStore(s => s.start);
  const pause = useSimulationStore(s => s.pause);
  const step = useSimulationStore(s => s.step);
  const reset = useSimulationStore(s => s.reset);
  const status = useSimulationStore(s => s.status);
  const setViewingStep = useSimulationStore(s => s.setViewingStep);
  const setTargetFloor = useSimulationStore(s => s.setTargetFloor);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable) return;

      switch (e.key) {
        case ' ': {
          // Do not hijack Space when user is activating a focused button or link
          if (tag === 'BUTTON' || tag === 'A' || el?.getAttribute('role') === 'button') return;
          e.preventDefault();
          if (status === 'running') {
            pause();
          } else if (status === 'paused' || status === 'idle') {
            start();
          }
          break;
        }

        case 'ArrowRight':
        case '.':
          e.preventDefault();
          step();
          break;

        case 'R':
          // Require Shift+R to prevent accidental resets
          if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            reset();
          }
          break;

        case '1': case '2': case '3': case '4': case '5': {
          const idx = parseInt(e.key, 10) - 1;
          if (idx >= 0 && idx < HALL_IDS.length) {
            e.preventDefault();
            setTargetFloor(HALL_IDS[idx]);
            callbacks.onNavigateHall?.(idx);
          }
          break;
        }

        case 'Escape':
          e.preventDefault();
          callbacks.onEscape?.();
          setViewingStep(null);
          break;

        case 'e':
        case 'E':
          if (!e.ctrlKey && !e.metaKey) {
            e.preventDefault();
            callbacks.onToggleExport?.();
          }
          break;

        case '?':
          e.preventDefault();
          callbacks.onToggleHelp?.();
          break;

        case 'l':
        case 'L':
          if (!e.ctrlKey && !e.metaKey) {
            e.preventDefault();
            setViewingStep(null);
          }
          break;
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [status, start, pause, step, reset, setViewingStep, setTargetFloor, callbacks]);
}
