#!/usr/bin/env npx tsx

import {
  buildExperimentCatalog,
  writeExperimentCatalog,
} from '../lib/research/experiment-catalog';

const rootDir = process.cwd();
const catalog = buildExperimentCatalog(rootDir);
writeExperimentCatalog(rootDir, catalog);
console.log(
  `Wrote ${catalog.experimentCount} experiments and `
  + `${catalog.expectedRunCount} planned runs to docs/experiment-catalog.json`
);
