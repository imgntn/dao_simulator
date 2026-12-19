/**
 * Centralized Research Results Repository
 *
 * Provides safe path resolution, traversal guards, directory listing, and
 * JSON artifact loading under results/ for API routes and scripts.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { join, resolve, sep } from 'path';

export function getResultsRoot(cwd: string = process.cwd()): string {
  return resolve(cwd, 'results');
}

/**
 * Safely resolve a relative path inside results/, returning null if it escapes
 * the results root via traversal (`..`) or null bytes.
 */
export function resolveSafeResultPath(
  relativeSegments: string[],
  resultsRoot: string = getResultsRoot()
): string | null {
  if (relativeSegments.some(s => !s || s.includes('\0') || s === '..' || s.includes('..'))) {
    return null;
  }
  const normalizedRoot = resolve(resultsRoot);
  const candidate = resolve(normalizedRoot, ...relativeSegments);
  if (candidate !== normalizedRoot && !candidate.startsWith(normalizedRoot + sep)) {
    return null;
  }
  return candidate;
}

/** Read and parse a JSON artifact safely; returns null on missing/invalid JSON. */
export function readJsonResult<T = unknown>(filePath: string): T | null {
  if (!existsSync(filePath)) return null;
  try {
    return JSON.parse(readFileSync(filePath, 'utf-8')) as T;
  } catch {
    return null;
  }
}

/** List immediate subdirectories under results/ (optionally filtered). */
export function listResultDirectories(resultsRoot: string = getResultsRoot()): string[] {
  if (!existsSync(resultsRoot)) return [];
  return readdirSync(resultsRoot).filter(name => {
    try {
      return statSync(join(resultsRoot, name)).isDirectory();
    } catch {
      return false;
    }
  });
}
