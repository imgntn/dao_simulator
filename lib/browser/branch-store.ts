/**
 * Branch Store (Zustand)
 *
 * Manages true counterfactual "What-If" branching:
 * Spawns a paired Web Worker initialized with the exact same seed & config,
 * deterministically replays to `forkStep`, applies the chosen counterfactual
 * intervention, and tracks its diverging trajectory alongside the main run.
 */

'use client';

import { create } from 'zustand';
import type { SimulationSnapshot, BrowserSimConfig, WorkerOutMessage } from './worker-protocol';
import type { CalibrationProfile } from '../digital-twins/calibration-loader';

export type BranchStatus = 'idle' | 'forking' | 'paused' | 'running' | 'error';

export interface BranchState {
  active: boolean;
  status: BranchStatus;
  error: string | null;
  forkStep: number;
  mainHistory: SimulationSnapshot[];
  branchHistory: SimulationSnapshot[];
  branchConfig: BrowserSimConfig | null;
  intervention: Partial<BrowserSimConfig>;
  worker: Worker | null;

  // Actions
  startBranch: (forkSnapshot: SimulationSnapshot, config: BrowserSimConfig, mainHistory: SimulationSnapshot[]) => void;
  launchCounterfactual: (
    intervention: Partial<BrowserSimConfig>,
    calibrationProfiles: Record<string, CalibrationProfile>,
    marketData: Record<string, Array<{ step: number; price: number }>>
  ) => void;
  startBranchLoop: () => void;
  pauseBranchLoop: () => void;
  stepBranch: () => void;
  closeBranch: () => void;
}

const MAX_BRANCH_HISTORY = 500;

export const useBranchStore = create<BranchState>((set, get) => ({
  active: false,
  status: 'idle',
  error: null,
  forkStep: 0,
  mainHistory: [],
  branchHistory: [],
  branchConfig: null,
  intervention: {},
  worker: null,

  startBranch: (forkSnapshot, config, mainHistory) => {
    const prevWorker = get().worker;
    if (prevWorker) prevWorker.terminate();
    set({
      active: true,
      status: 'idle',
      error: null,
      forkStep: forkSnapshot.step,
      mainHistory: mainHistory.filter(s => s.step >= forkSnapshot.step),
      branchHistory: [forkSnapshot],
      branchConfig: { ...config },
      intervention: {},
      worker: null,
    });
  },

  launchCounterfactual: (intervention, calibrationProfiles, marketData) => {
    const { branchConfig, forkStep, worker: prevWorker } = get();
    if (!branchConfig) return;
    if (prevWorker) prevWorker.terminate();

    set({
      status: 'forking',
      error: null,
      intervention,
      branchHistory: [],
    });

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
            config: branchConfig,
            calibrationProfiles,
            marketData,
          });
          break;
        case 'initialized':
          worker.postMessage({
            type: 'runToStep',
            targetStep: forkStep,
            postForkChanges: intervention,
          });
          break;
        case 'forkReady':
          set({
            status: 'running',
            branchHistory: [msg.snapshot],
          });
          worker.postMessage({ type: 'start' });
          break;
        case 'stepComplete':
          set(prev => {
            const next = [...prev.branchHistory, msg.snapshot];
            if (next.length > MAX_BRANCH_HISTORY) {
              next.splice(0, next.length - MAX_BRANCH_HISTORY);
            }
            return { branchHistory: next };
          });
          break;
        case 'error':
          set({ status: 'error', error: msg.message });
          break;
      }
    };

    worker.onerror = (err) => {
      set({ status: 'error', error: err.message || 'Counterfactual worker crashed' });
    };

    set({ worker });
  },

  startBranchLoop: () => {
    const { worker, status } = get();
    if (!worker || status !== 'paused') return;
    worker.postMessage({ type: 'start' });
    set({ status: 'running' });
  },

  pauseBranchLoop: () => {
    const { worker, status } = get();
    if (!worker || status !== 'running') return;
    worker.postMessage({ type: 'pause' });
    set({ status: 'paused' });
  },

  stepBranch: () => {
    const { worker, status } = get();
    if (!worker || status === 'forking' || status === 'idle') return;
    if (status === 'running') {
      worker.postMessage({ type: 'pause' });
      set({ status: 'paused' });
    }
    worker.postMessage({ type: 'step' });
  },

  closeBranch: () => {
    const { worker } = get();
    if (worker) {
      worker.postMessage({ type: 'dispose' });
      worker.terminate();
    }
    set({
      active: false,
      status: 'idle',
      error: null,
      forkStep: 0,
      mainHistory: [],
      branchHistory: [],
      branchConfig: null,
      intervention: {},
      worker: null,
    });
  },
}));
