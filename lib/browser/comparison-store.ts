'use client';

import { create } from 'zustand';
import type {
  SimulationSnapshot,
  BrowserSimConfig,
  WorkerOutMessage,
} from './worker-protocol';
import type { CalibrationProfile } from '../digital-twins/calibration-loader';

export type ComparisonStatus = 'idle' | 'initializing' | 'running' | 'paused' | 'error';

export interface ComparisonState {
  status: ComparisonStatus;
  snapshot: SimulationSnapshot | null;
  history: SimulationSnapshot[];
  error: string | null;
  config: BrowserSimConfig;
  worker: Worker | null;

  initialize: (
    config: BrowserSimConfig,
    calibrationProfiles: Record<string, CalibrationProfile>,
    marketData: Record<string, Array<{ step: number; price: number }>>
  ) => void;
  start: () => void;
  pause: () => void;
  step: () => void;
  reset: (config: BrowserSimConfig) => void;
  updateConfig: (config: Partial<BrowserSimConfig>) => void;
  dispose: () => void;
}

const MAX_HISTORY = 500;
const FULL_SNAPSHOT_WINDOW = 60;

function compactOldSnapshot(snap: SimulationSnapshot): SimulationSnapshot {
  if (snap.agents.length === 0 && snap.proposals.length === 0) return snap;
  return { ...snap, agents: [], proposals: [] };
}

export const useComparisonStore = create<ComparisonState>((set, get) => {
  let pendingSnapshots: SimulationSnapshot[] = [];
  let rafId: number | null = null;

  const flushSnapshots = () => {
    rafId = null;
    if (pendingSnapshots.length === 0) return;
    const batch = pendingSnapshots;
    pendingSnapshots = [];
    if (get().status === 'initializing') return;

    set(prev => {
      const nextHistory = [...prev.history, ...batch];
      if (nextHistory.length > MAX_HISTORY) {
        nextHistory.splice(0, nextHistory.length - MAX_HISTORY);
      }
      const compactCutoff = nextHistory.length - FULL_SNAPSHOT_WINDOW;
      for (let i = 0; i < compactCutoff; i++) {
        nextHistory[i] = compactOldSnapshot(nextHistory[i]);
      }
      return {
        snapshot: batch[batch.length - 1],
        history: nextHistory,
      };
    });
  };

  const clearPending = () => {
    pendingSnapshots = [];
    if (rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  return {
    status: 'idle',
    snapshot: null,
    history: [],
    error: null,
    config: {
      daoId: 'aave',
      stepsPerSecond: 10,
      totalSteps: 720,
      seed: 42,
      forumEnabled: true,
      blackSwanEnabled: false,
    },
    worker: null,

    initialize: (config, calibrationProfiles, marketData) => {
      const state = get();
      if (state.worker) state.worker.terminate();
      clearPending();

      set({ status: 'initializing', config, history: [], snapshot: null, error: null });

      const worker = new Worker(
        new URL('./simulation-worker.ts', import.meta.url),
        { type: 'module' }
      );

      worker.onmessage = (event: MessageEvent<WorkerOutMessage>) => {
        const msg = event.data;
        switch (msg.type) {
          case 'ready':
            worker.postMessage({
              type: 'init',
              config: get().config,
              calibrationProfiles,
              marketData,
            });
            break;
          case 'initialized':
            clearPending();
            set({ status: 'paused' });
            break;
          case 'stepComplete':
            if (get().status === 'initializing') break;
            pendingSnapshots.push(msg.snapshot);
            if (rafId === null) {
              if (typeof requestAnimationFrame !== 'undefined') {
                rafId = requestAnimationFrame(flushSnapshots);
              } else {
                flushSnapshots();
              }
            }
            break;
          case 'error':
            clearPending();
            set({ status: 'error', error: msg.message });
            break;
          case 'disposed':
            clearPending();
            set({ status: 'idle', worker: null });
            break;
        }
      };

      worker.onerror = (event) => {
        clearPending();
        set({ status: 'error', error: event.message || 'Comparison worker crashed' });
      };

      set({ worker });
    },

    start: () => {
      const { worker, status } = get();
      if (!worker || (status !== 'paused' && status !== 'idle')) return;
      worker.postMessage({ type: 'start' });
      set({ status: 'running' });
    },

    pause: () => {
      const { worker, status } = get();
      if (!worker || status !== 'running') return;
      worker.postMessage({ type: 'pause' });
      set({ status: 'paused' });
    },

    step: () => {
      const { worker, status } = get();
      if (!worker || status === 'initializing') return;
      if (status === 'running') {
        worker.postMessage({ type: 'pause' });
        set({ status: 'paused' });
      }
      worker.postMessage({ type: 'step' });
    },

    reset: (config) => {
      const { worker } = get();
      if (!worker) return;
      clearPending();
      set({ status: 'initializing', history: [], snapshot: null, error: null, config });
      worker.postMessage({ type: 'reset', config });
    },

    updateConfig: (partial) => {
      set(prev => ({ config: { ...prev.config, ...partial } }));
    },

    dispose: () => {
      const { worker } = get();
      clearPending();
      if (worker) {
        worker.postMessage({ type: 'dispose' });
        worker.terminate();
      }
      set({ status: 'idle', worker: null, snapshot: null, history: [], error: null });
    },
  };
});
