#!/usr/bin/env npx tsx
/**
 * Unified Research & Paper CLI Dispatcher
 *
 * Groups the repository's 70+ npm scripts behind 4 intuitive namespaces:
 *   npm run cli -- campaign <verify|run|reanalyze|finalize>
 *   npm run cli -- calibrate <fast|full|smoke|trend>
 *   npm run cli -- catalog <experiments|pilots|current-pilot|robustness>
 *   npm run cli -- paper <update|charts|compile|summary|pack>
 */

import { spawnSync } from 'node:child_process';

const ROUTES: Record<string, Record<string, string>> = {
  campaign: {
    verify: 'campaign:verify',
    run: 'campaign:run',
    reanalyze: 'campaign:reanalyze',
    finalize: 'campaign:finalize-publication',
    abort: 'campaign:abort',
  },
  calibrate: {
    fast: 'calibration-loop:fast',
    full: 'calibration-loop:full',
    smoke: 'calibration-loop:smoke',
    trend: 'calibration-loop:trend',
  },
  catalog: {
    experiments: 'catalog:experiments',
    pilots: 'catalog:pilots',
    'current-pilot': 'catalog:current-pilot',
    robustness: 'catalog:robustness',
  },
  paper: {
    update: 'paper:update',
    charts: 'paper:charts',
    compile: 'paper:compile',
    summary: 'paper:summary',
    pack: 'paper:pack',
  },
};

const [group, sub, ...rest] = process.argv.slice(2);
const scriptName = group && sub ? ROUTES[group]?.[sub] : undefined;

if (!scriptName) {
  console.log('Usage: npm run cli -- <group> <command> [args...]\n');
  for (const [g, cmds] of Object.entries(ROUTES)) {
    console.log(`  ${g.padEnd(10)} ${Object.keys(cmds).join(' | ')}`);
  }
  process.exit(group ? 1 : 0);
}

const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const args = ['run', scriptName, ...(rest.length ? ['--', ...rest] : [])];
const res = spawnSync(npmBin, args, { stdio: 'inherit' });
process.exit(res.status ?? 0);
