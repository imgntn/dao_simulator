#!/usr/bin/env npx tsx

import * as path from 'node:path';
import {
  reanalyzeCampaign,
  verifyCampaignReanalysis,
} from '../lib/research/campaign-reanalysis';

interface Arguments {
  campaignDir?: string;
  outputDir?: string;
  reanalysisId?: string;
  experimentIds: string[];
  designConfigDir?: string;
  verifyDir?: string;
}

function parseArguments(argv: string[]): Arguments {
  const values = new Map<string, string>();
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    if (!key.startsWith('--')) throw new Error(`Unexpected argument: ${key}`);
    const value = argv[index + 1];
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${key}`);
    values.set(key, value);
    index += 1;
  }
  return {
    campaignDir: values.get('--campaign-dir'),
    outputDir: values.get('--output-dir'),
    reanalysisId: values.get('--reanalysis-id'),
    experimentIds: (values.get('--experiment-ids') ?? '')
      .split(',')
      .map(value => value.trim())
      .filter(Boolean),
    designConfigDir: values.get('--design-config-dir'),
    verifyDir: values.get('--verify'),
  };
}

function main(): void {
  const args = parseArguments(process.argv.slice(2));
  if (args.verifyDir) {
    const verification = verifyCampaignReanalysis(args.verifyDir);
    if (!verification.valid) {
      throw new Error(`Reanalysis verification failed: ${verification.errors.join('; ')}`);
    }
    console.log(`Verified campaign reanalysis: ${path.resolve(args.verifyDir)}`);
    return;
  }
  if (!args.campaignDir || !args.outputDir || !args.reanalysisId) {
    throw new Error(
      '--campaign-dir, --output-dir, --reanalysis-id, and --experiment-ids are required'
    );
  }
  const manifest = reanalyzeCampaign({
    campaignDir: args.campaignDir,
    outputDir: args.outputDir,
    reanalysisId: args.reanalysisId,
    experimentIds: args.experimentIds,
    designConfigDir: args.designConfigDir,
  });
  console.log(
    `Verified reanalysis ${manifest.reanalysisId}: `
    + `${manifest.sourceRuns.length} source runs, ${path.resolve(args.outputDir)}`
  );
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
}
