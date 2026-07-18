#!/usr/bin/env npx tsx

import {
  buildExperimentCatalog,
  discoverExperimentConfigs,
  writeExperimentCatalog,
} from '../lib/research/experiment-catalog';

const rootDir = process.cwd();
const configPaths = [
  ...discoverExperimentConfigs(rootDir, 'experiments/paper'),
  ...discoverExperimentConfigs(rootDir, 'experiments/robustness-final'),
];
const catalog = buildExperimentCatalog(rootDir, configPaths);
writeExperimentCatalog(rootDir, catalog);
console.log(
  `Wrote ${catalog.experimentCount} experiments and `
  + `${catalog.expectedRunCount} planned runs to docs/experiment-catalog.json`
);
