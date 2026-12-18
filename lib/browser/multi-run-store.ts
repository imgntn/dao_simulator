/**
 * Multi-Run Store
 *
 * Manages bounded parallel Monte Carlo simulation runs using fast headless
 * batch worker execution for computing mean, std, and 95% CI.
 */

'use client';

import { create } from 'zustand';
import type { BrowserSimConfig, WorkerOutMessage } from './worker-protocol';

export interface RunResult {
  seed: number;
  treasury: number;
  tokenPrice: number;
  gini: number;
  participation: number;
  proposalsApproved: number;
  proposalsRejected: number;
  memberCount: number;
}

export interface MetricStats {
  mean: number;
  std: number;
  ci95Low: number;
  ci95High: number;
  values: number[];
}

export interface MultiRunState {
  running: boolean;
  totalRuns: number;
  completedRuns: number;
  failedRuns: number;
  error: string | null;
  results: RunResult[];
  stats: Record<string, MetricStats> | null;
  workers: Worker[];

  // Actions
  startRuns: (
    config: BrowserSimConfig,
    numRuns: number,
    calibrationProfiles: Record<string, unknown>,
    marketData: Record<string, unknown>
  ) => void;
  cancelRuns: () => void;
  reset: () => void;
}

function computeStats(values: number[]): MetricStats {
  const n = values.length;
  if (n === 0) return { mean: 0, std: 0, ci95Low: 0, ci95High: 0, values: [] };
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / Math.max(1, n - 1);
  const std = Math.sqrt(variance);
  const se = std / Math.sqrt(n);
  const t = 1.96;
  return {
    mean,
    std,
    ci95Low: mean - t * se,
    ci95High: mean + t * se,
    values,
  };
}

function finalizeStats(results: RunResult[]): Record<string, MetricStats> | null {
  if (results.length === 0) return null;
  const metricKeys: Array<{ key: keyof RunResult; label: string }> = [
    { key: 'treasury', label: 'Treasury' },
    { key: 'tokenPrice', label: 'Token Price' },
    { key: 'gini', label: 'Gini' },
    { key: 'participation', label: 'Participation' },
    { key: 'proposalsApproved', label: 'Approved' },
    { key: 'proposalsRejected', label: 'Rejected' },
    { key: 'memberCount', label: 'Members' },
  ];

  const stats: Record<string, MetricStats> = {};
  for (const { key, label } of metricKeys) {
    stats[label] = computeStats(results.map(r => r[key] as number));
  }
  return stats;
}

export const useMultiRunStore = create<MultiRunState>((set, get) => ({
  running: false,
  totalRuns: 0,
  completedRuns: 0,
  failedRuns: 0,
  error: null,
  results: [],
  stats: null,
  workers: [],

  startRuns: (config, numRuns, calibrationProfiles, marketData) => {
    const state = get();
    if (state.running) return;

    for (const w of state.workers) w.terminate();

    const baseSeed = config.seed ?? 42;
    const seeds = Array.from({ length: numRuns }, (_, i) => baseSeed + i * 1000);
    const maxConcurrency = Math.min(
      numRuns,
      Math.max(2, Math.min(4, typeof navigator !== 'undefined' ? (navigator.hardwareConcurrency || 4) : 4))
    );

    const results: RunResult[] = [];
    const activeWorkers = new Set<Worker>();
    let nextQueueIndex = 0;
    let settledCount = 0;
    let failedCount = 0;
    let lastError: string | null = null;
    const isCancelled = () => !get().running;

    set({
      running: true,
      totalRuns: numRuns,
      completedRuns: 0,
      failedRuns: 0,
      error: null,
      results: [],
      stats: null,
      workers: [],
    });

    const checkDone = () => {
      if (isCancelled()) return;
      if (settledCount >= numRuns) {
        for (const w of activeWorkers) w.terminate();
        activeWorkers.clear();
        set({
          running: false,
          completedRuns: results.length,
          failedRuns: failedCount,
          error: lastError,
          results: [...results],
          stats: finalizeStats(results),
          workers: [],
        });
      }
    };

    const launchNext = () => {
      if (isCancelled() || nextQueueIndex >= seeds.length) {
        checkDone();
        return;
      }

      const seed = seeds[nextQueueIndex++];
      const runConfig: BrowserSimConfig = { ...config, seed };
      const worker = new Worker(
        new URL('./simulation-worker.ts', import.meta.url),
        { type: 'module' }
      );
      activeWorkers.add(worker);
      set({ workers: Array.from(activeWorkers) });

      const finishWorker = (runResult: RunResult | null, errMessage?: string) => {
        if (!activeWorkers.has(worker)) return;
        activeWorkers.delete(worker);
        worker.terminate();

        settledCount++;
        if (runResult) {
          results.push(runResult);
        } else {
          failedCount++;
          if (errMessage) lastError = errMessage;
        }

        if (!isCancelled()) {
          set({
            completedRuns: results.length,
            failedRuns: failedCount,
            error: lastError,
            results: [...results],
            workers: Array.from(activeWorkers),
          });
          launchNext();
        }
      };

      worker.onmessage = (event: MessageEvent<WorkerOutMessage>) => {
        const msg = event.data;
        if (msg.type === 'ready') {
          worker.postMessage({
            type: 'runBatch',
            config: runConfig,
            calibrationProfiles,
            marketData,
            steps: Math.max(1, config.totalSteps || 180),
          });
        } else if (msg.type === 'batchComplete') {
          const s = msg.summary;
          finishWorker({
            seed,
            treasury: s.treasuryFunds,
            tokenPrice: s.tokenPrice,
            gini: s.gini,
            participation: s.avgParticipationRate,
            proposalsApproved: s.proposalsApproved,
            proposalsRejected: s.proposalsRejected,
            memberCount: s.memberCount,
          });
        } else if (msg.type === 'error') {
          console.error(`[MultiRun seed=${seed}]`, msg.message);
          finishWorker(null, msg.message);
        }
      };

      worker.onerror = (event) => {
        const message = event.message || `Worker crashed on seed ${seed}`;
        console.error(`[MultiRun seed=${seed}]`, message);
        finishWorker(null, message);
      };
    };

    for (let i = 0; i < maxConcurrency; i++) {
      launchNext();
    }

    // Store cancel hook via worker termination
    const origCancel = get().cancelRuns;
    void origCancel;
  },

  cancelRuns: () => {
    const { workers } = get();
    for (const w of workers) w.terminate();
    set({ running: false, workers: [], completedRuns: 0, failedRuns: 0 });
  },

  reset: () => {
    const { workers } = get();
    for (const w of workers) w.terminate();
    set({
      running: false,
      totalRuns: 0,
      completedRuns: 0,
      failedRuns: 0,
      error: null,
      results: [],
      stats: null,
      workers: [],
    });
  },
}));
