/**
 * Shared Atomic Checkpoint I/O Utilities
 *
 * Provides Windows-safe atomic JSON writes (write-to-temp + rename with
 * transient EPERM/EBUSY retry) and safe cleanup for experiment & batch runners.
 */

import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'fs';
import { dirname } from 'path';

const TRANSIENT_FS_CODES = new Set(['EPERM', 'EBUSY', 'EACCES']);

function sleepSync(ms: number): void {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    // short bounded busy-wait for synchronous retry path
  }
}

export function writeJsonAtomic(filePath: string, data: unknown, maxRetries = 5): void {
  mkdirSync(dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      renameSync(tempPath, filePath);
      return;
    } catch (err) {
      lastError = err;
      const code = (err as NodeJS.ErrnoException)?.code;
      if (!code || !TRANSIENT_FS_CODES.has(code) || attempt === maxRetries) {
        try {
          rmSync(tempPath, { force: true });
        } catch {
          // ignore cleanup failure
        }
        throw err;
      }
      sleepSync(25 * (attempt + 1));
    }
  }
  throw lastError;
}

export function readJsonCheckpoint<T>(filePath: string): T | null {
  if (!existsSync(filePath)) return null;
  try {
    return JSON.parse(readFileSync(filePath, 'utf-8')) as T;
  } catch {
    return null;
  }
}

export function removeCheckpointFile(filePath: string, maxRetries = 5): boolean {
  if (!existsSync(filePath)) return true;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      rmSync(filePath, { force: true });
      return true;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (!code || !TRANSIENT_FS_CODES.has(code) || attempt === maxRetries) {
        return false;
      }
      sleepSync(25 * (attempt + 1));
    }
  }
  return false;
}
