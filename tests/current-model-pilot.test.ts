import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import yaml from 'yaml';
import { validateExperimentConfig } from '../lib/research/experiment-config-validator';
import type { ExperimentConfig } from '../lib/research/experiment-config';

const pilotDir = path.join(process.cwd(), 'experiments', 'current-model-pilot');

describe('current-model pilot configs', () => {
  it('contains exactly the narrowed RQ1 and RQ2 pilots', () => {
    const files = fs.readdirSync(pilotDir).filter(file => file.endsWith('.yaml')).sort();
    expect(files).toEqual([
      '03-sensitivity-quorum.yaml',
      '04-governance-capture-mitigations.yaml',
    ]);
  });

  it('uses ten paired seeds and small current-model designs', () => {
    const configs = fs.readdirSync(pilotDir)
      .filter(file => file.endsWith('.yaml'))
      .map(file => yaml.parse(fs.readFileSync(path.join(pilotDir, file), 'utf8')) as ExperimentConfig);
    for (const config of configs) {
      validateExperimentConfig(config);
      expect(config.id).toMatch(/^current-model-rq[12]-/);
      expect(config.execution.seedStrategy).toBe('fixed');
      expect(config.execution.runsPerConfig).toBe(10);
      expect(config.execution.fixedSeeds).toHaveLength(10);
      expect(config.execution.stepsPerRun).toBe(1200);
      expect(config.tags).toContain('current-model');
      expect(config.output.directory).toContain('results/current-model-pilot');
      expect(config.research?.classification).toBe('exploratory');
      expect(config.research?.publicationRole).toBe('pilot-development');
    }
  });

  it('keeps RQ1 and RQ2 within the overhaul scope', () => {
    const configs = fs.readdirSync(pilotDir)
      .filter(file => file.endsWith('.yaml'))
      .map(file => yaml.parse(fs.readFileSync(path.join(pilotDir, file), 'utf8')) as ExperimentConfig);
    expect(configs.map(config => config.research?.researchQuestionIds).flat().sort()).toEqual(['RQ1', 'RQ2']);
    const quorum = configs.find(config => config.id === 'current-model-rq1-quorum-pilot')!;
    const capture = configs.find(config => config.id === 'current-model-rq2-capture-pilot')!;
    expect(quorum.sweep?.parameter).toBe('governance_config.quorumPercentage');
    expect(quorum.sweep?.values).toHaveLength(5);
    expect(capture.sweep?.grid).toHaveLength(2);
    expect(capture.sweep?.grid?.flatMap(dimension => dimension.values ?? [])).toEqual([0, 0.05, 0, 250]);
  });
});
