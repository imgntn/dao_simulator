#!/usr/bin/env npx tsx

import * as fs from 'node:fs';
import * as path from 'node:path';
import yaml from 'yaml';
import type { ExperimentConfig } from '../lib/research/experiment-config';
import { buildPilotConfig } from '../lib/research/pilot-config';
import { PILOT_SEEDS } from '../lib/research/pilot-config';

const ROOT = process.cwd();
const PAPER_DIR = path.join(ROOT, 'experiments', 'paper');
const TARGET_DIR = path.join(ROOT, 'experiments', 'current-model-pilot');
const CURRENT_MODEL_SEEDS = [
  920_001, 920_019, 920_031, 920_043, 920_057,
  920_069, 920_081, 920_097, 920_109, 920_121,
] as const;

const SOURCES = [
  {
    file: '03-sensitivity-quorum.yaml',
    id: 'current-model-rq1-quorum-pilot',
    slug: 'rq1-quorum-participation',
  },
  {
    file: '04-governance-capture-mitigations.yaml',
    id: 'current-model-rq2-capture-pilot',
    slug: 'rq2-capture-mitigation',
  },
] as const;

function atomicWrite(filePath: string, contents: string): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.tmp-${process.pid}`;
  fs.writeFileSync(temporaryPath, contents, 'utf8');
  fs.renameSync(temporaryPath, filePath);
}

function buildCurrentModelPilot(source: ExperimentConfig, id: string, slug: string): ExperimentConfig {
  const pilot = buildPilotConfig(source);
  pilot.id = id;
  pilot.name = `Current-model pilot - ${source.name}`;
  pilot.version = '2.0.0';
  pilot.description = 'Small paired-seed pilot for the current-model overhaul. It estimates endpoint variation and power before any confirmatory campaign.';
  pilot.tags = [...new Set([...(pilot.tags ?? []), 'current-model', 'overhaul'])];
  pilot.execution = {
    ...pilot.execution,
    runsPerConfig: CURRENT_MODEL_SEEDS.length,
    fixedSeeds: [...CURRENT_MODEL_SEEDS],
    workers: 2,
    stepsPerRun: 1200,
    baseSeed: undefined,
  };
  pilot.output = {
    ...pilot.output,
    directory: path.posix.join('results', 'current-model-pilot', slug),
    includeTimeline: false,
    timelineStride: undefined,
    includeRawRuns: true,
    includeManifest: true,
  };
  if (pilot.research) {
    pilot.research.estimatedRuntimeMinutes = 20;
    pilot.research.hypothesis = `${pilot.research.hypothesis} This is a current-model gate, not confirmatory evidence.`;
  }
  if (pilot.id === 'current-model-rq1-quorum-pilot') {
    // Narrowed around the active quorum transition region per CURRENT_MODEL_PILOT_DECISION.md
    pilot.sweep = {
      parameter: 'governance_config.quorumPercentage',
      values: [0.12, 0.16, 0.20, 0.24, 0.28],
    };
  } else {
    // Binding voting-power cap (0.05) + active quadratic attenuation (250)
    pilot.sweep = {
      grid: [
        { parameter: 'vote_power_cap_fraction', values: [0, 0.05] },
        { parameter: 'vote_power_quadratic_threshold', values: [0, 250] },
      ],
    };
  }
  return pilot;
}

function main(): void {
  if (PILOT_SEEDS.length >= CURRENT_MODEL_SEEDS.length) {
    throw new Error('Current-model pilot must use a larger seed block than the legacy pilot');
  }
  for (const sourceSpec of SOURCES) {
    const sourcePath = path.join(PAPER_DIR, sourceSpec.file);
    const source = yaml.parse(fs.readFileSync(sourcePath, 'utf8')) as ExperimentConfig;
    const pilot = buildCurrentModelPilot(source, sourceSpec.id, sourceSpec.slug);
    const target = path.join(TARGET_DIR, sourceSpec.file);
    atomicWrite(
      target,
      `# Generated from experiments/paper/${sourceSpec.file}; regenerate with npm run catalog:current-pilot.\n`
        + yaml.stringify(pilot, { lineWidth: 0 }),
    );
    console.log(path.relative(ROOT, target).replace(/\\/g, '/'));
  }
}

main();
