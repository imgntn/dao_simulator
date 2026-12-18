'use client';

import type { SimulationSnapshot, WorkerInMessage, WorkerOutMessage } from './worker-protocol';

/**
 * Shared Web Worker factory + rAF snapshot batcher used by simulation stores.
 * Eliminates duplicated worker setup and frame-throttling boilerplate.
 */
export function createSimWorker(
  onMessage: (msg: WorkerOutMessage) => void,
  onError: (message: string) => void
): Worker {
  const worker = new Worker(
    new URL('./simulation-worker.ts', import.meta.url),
    { type: 'module' }
  );
  worker.onmessage = (event: MessageEvent<WorkerOutMessage>) => onMessage(event.data);
  worker.onerror = (event) => onError(event.message || 'Simulation worker crashed');
  return worker;
}

export function postWorkerMessage(worker: Worker | null, msg: WorkerInMessage): void {
  if (!worker) return;
  worker.postMessage(msg);
}

export function createSnapshotBatcher(onFlush: (batch: SimulationSnapshot[]) => void) {
  let pending: SimulationSnapshot[] = [];
  let rafId: number | null = null;

  const flush = () => {
    rafId = null;
    if (pending.length === 0) return;
    const batch = pending;
    pending = [];
    onFlush(batch);
  };

  return {
    push(snapshot: SimulationSnapshot) {
      pending.push(snapshot);
      if (rafId === null) {
        if (typeof requestAnimationFrame !== 'undefined') {
          rafId = requestAnimationFrame(flush);
        } else {
          flush();
        }
      }
    },
    clear() {
      pending = [];
      if (rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    },
  };
}
