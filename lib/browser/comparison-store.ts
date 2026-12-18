'use client';

import { create } from 'zustand';
import type {
  SimulationSnapshot,
  BrowserSimConfig,
  WorkerOutMessage,
} from './worker-protocol';
import type { CalibrationProfile } from '../digital-twins/calibration-loader';
import { createSimWorker, createSnapshotBatcher } from './worker-client';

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
  const batcher = createSnapshotBatcher((batch) => {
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
  });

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
      batcher.clear();

      set({ status: 'initializing', config, history: [], snapshot: null, error: null });

      const worker = createSimWorker(
        (msg: WorkerOutMessage) => {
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
              batcher.clear();
              set({ status: 'paused' });
              break;
            case 'stepComplete':
              if (get().status === 'initializing') break;
              batcher.push(msg.snapshot);
              break;
            case 'error':
              batcher.clear();
              set({ status: 'error', error: msg.message });
              break;
            case 'disposed':
              batcher.clear();
              set({ status: 'idle', worker: null });
              break;
          }
        },
        (errMsg) => {
          batcher.clear();
          set({ status: 'error', error: errMsg });
        }
      );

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
      batcher.clear();
      set({ status: 'initializing', history: [], snapshot: null, error: null, config });
      worker.postMessage({ type: 'reset', config });
    },

    updateConfig: (partial) => {
      set(prev => ({ config: { ...prev.config, ...partial } }));
    },

    dispose: () => {
      const { worker } = get();
      batcher.clear();
      if (worker) {
        worker.postMessage({ type: 'dispose' });
        worker.terminate();
      }
      set({ status: 'idle', worker: null, snapshot: null, history: [], error: null });
    },
  };
});
