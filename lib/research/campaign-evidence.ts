import * as fs from 'fs';
import * as path from 'path';
import {
  loadCampaign,
  sha256File,
  verifyCampaign,
  type CampaignManifest,
  type VerificationResult,
} from './campaign-manifest';

export interface CampaignEvidenceSummary {
  path: string;
  manifest: CampaignManifest;
  verification: VerificationResult | null;
  conditionCounts: Record<string, number>;
  analysis: unknown | null;
  claims: unknown | null;
}

export function listCampaignEvidence(
  rootDir: string,
  options: { verify?: boolean } = {},
): CampaignEvidenceSummary[] {
  const manifests = [
    ...findManifestFiles(path.join(rootDir, 'artifacts', 'campaigns')),
    ...findManifestFiles(path.join(rootDir, 'results', 'campaigns')),
  ];
  return manifests.map(manifestPath => {
    const campaignDir = path.dirname(manifestPath);
    const manifest = loadCampaign(campaignDir);
    const conditionCounts: Record<string, number> = {};
    for (const run of manifest.runs) {
      conditionCounts[run.conditionId] = (conditionCounts[run.conditionId] ?? 0) + 1;
    }
    return {
      path: path.relative(rootDir, campaignDir).replace(/\\/g, '/'),
      manifest,
      verification: options.verify ? verifyCampaign(campaignDir) : null,
      conditionCounts,
      analysis: readIndexedJson(campaignDir, manifest, 'campaign-analysis'),
      claims: readIndexedJson(campaignDir, manifest, 'claim-registry'),
    };
  }).sort((a, b) => b.manifest.createdAt.localeCompare(a.manifest.createdAt));
}

export function readVerifiedCampaignRun(
  rootDir: string,
  campaignId: string,
  runId: string,
): unknown {
  if (!/^[a-z0-9][a-z0-9._-]+$/i.test(campaignId)) {
    throw new Error('Invalid campaign identifier');
  }
  if (!runId.trim() || runId.length > 240) throw new Error('Invalid run identifier');
  const candidates = [
    path.join(rootDir, 'artifacts', 'campaigns', campaignId),
    path.join(rootDir, 'results', 'campaigns', campaignId),
  ].filter(candidate => fs.existsSync(path.join(candidate, 'campaign-manifest.json')));
  if (candidates.length === 0) throw new Error(`Campaign not found: ${campaignId}`);
  if (candidates.length > 1) throw new Error(`Campaign identifier is ambiguous: ${campaignId}`);
  const campaignDir = candidates[0];
  const manifest = loadCampaign(campaignDir);
  if (manifest.state !== 'verified') throw new Error(`Campaign is not verified: ${campaignId}`);
  const verification = verifyCampaign(campaignDir);
  if (!verification.valid) {
    throw new Error(`Campaign verification failed: ${verification.errors.join('; ')}`);
  }
  const run = manifest.runs.find(candidate => candidate.runId === runId);
  if (!run) throw new Error(`Run not found: ${runId}`);
  const absolutePath = path.resolve(campaignDir, run.path);
  if (!absolutePath.startsWith(`${path.resolve(campaignDir)}${path.sep}`)) {
    throw new Error('Run path escapes the campaign');
  }
  return JSON.parse(fs.readFileSync(absolutePath, 'utf8')) as unknown;
}

function findManifestFiles(baseDir: string): string[] {
  if (!fs.existsSync(baseDir)) return [];
  const found: string[] = [];
  const stack = [baseDir];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const absolute = path.join(current, entry.name);
      if (entry.isDirectory()) stack.push(absolute);
      else if (entry.name === 'campaign-manifest.json') found.push(absolute);
    }
  }
  return found;
}

function readIndexedJson(
  campaignDir: string,
  manifest: CampaignManifest,
  artifactId: string,
): unknown | null {
  const artifact = manifest.artifacts.find(candidate => candidate.id === artifactId);
  if (!artifact) return null;
  const filePath = path.resolve(campaignDir, artifact.path);
  if (!filePath.startsWith(`${path.resolve(campaignDir)}${path.sep}`)) {
    return { error: `Indexed ${artifactId} path escapes the campaign` };
  }
  if (!fs.existsSync(filePath)) return { error: `Indexed ${artifactId} is missing` };
  if (
    fs.statSync(filePath).size !== artifact.bytes
    || sha256File(filePath) !== artifact.sha256
  ) {
    return { error: `Indexed ${artifactId} does not match its manifest hash` };
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as unknown;
  } catch (error) {
    return {
      error: `Invalid JSON in ${path.basename(filePath)}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }
}
