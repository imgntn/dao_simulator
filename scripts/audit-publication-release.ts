#!/usr/bin/env npx tsx

import * as fs from 'node:fs';
import * as path from 'node:path';
import { auditPublicationRelease } from '../lib/research/release-audit';

function outputPath(argv: string[]): string {
  const index = argv.indexOf('--output');
  const value = index >= 0 ? argv[index + 1] : undefined;
  if (index >= 0 && (!value || value.startsWith('--'))) {
    throw new Error('--output requires a path');
  }
  return path.resolve(value ?? 'results/release-audit/release-audit.json');
}

const destination = outputPath(process.argv.slice(2));
const report = auditPublicationRelease(process.cwd());
fs.mkdirSync(path.dirname(destination), { recursive: true });
fs.writeFileSync(destination, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(
  `Release audit ${report.passed ? 'passed' : 'failed'}: `
  + `${report.trackedFilesScanned} tracked files, `
  + `${report.historyCommitsScanned} commits, `
  + `${report.dependencies.packagesScanned} dependencies, `
  + `${report.findings.length} finding(s).`
);
console.log(`Report: ${destination}`);
if (!report.passed) process.exitCode = 1;
