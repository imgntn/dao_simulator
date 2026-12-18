/**
 * Server-side path utilities.
 *
 * Uses static `path` imports compatible with Next.js 16 Turbopack while marking
 * dynamic runtime paths with `turbopackIgnore` to avoid over-tracing.
 */

import _path from 'path';

const _process = globalThis['process' as keyof typeof globalThis] as NodeJS.Process;

let _root: string | undefined;

export function projectRoot(): string {
  if (!_root) _root = _process.cwd();
  return _root;
}

export function projectPath(...segments: string[]): string {
  return _path.join(/* turbopackIgnore: true */ projectRoot(), ...segments);
}

export function projectResolve(...segments: string[]): string {
  return _path.resolve(/* turbopackIgnore: true */ projectRoot(), ...segments);
}

export function isPathInside(basePath: string, candidatePath: string): boolean {
  const base = _path.resolve(/* turbopackIgnore: true */ basePath);
  const candidate = _path.resolve(/* turbopackIgnore: true */ candidatePath);
  const relative = _path.relative(base, candidate);
  return relative === '' || (!relative.startsWith('..') && !_path.isAbsolute(relative));
}
