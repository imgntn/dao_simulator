export type EvidenceView = 'overview' | 'effects' | 'claims' | 'compare' | 'runs' | 'metrics';

export const EVIDENCE_VIEWS: Array<{ id: EvidenceView; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'effects', label: 'Effects' },
  { id: 'claims', label: 'Claims' },
  { id: 'compare', label: 'Compare' },
  { id: 'runs', label: 'Source runs' },
  { id: 'metrics', label: 'Metrics' },
];

export interface CampaignRecord {
  path: string;
  manifest: {
    campaignId: string;
    state: string;
    createdAt: string;
    updatedAt: string;
    identitySha256: string;
    provenance: {
      gitCommit: string;
      gitDirty: boolean;
      lockfileSha256: string;
      configSha256: string;
      inputHashes: Record<string, string>;
      nodeVersion: string;
      platform: string;
      architecture: string;
      workerCount: number;
      rngAlgorithm: string;
      rngSchemaVersion: number;
    };
    accounting: {
      expected: number;
      attempted: number;
      completed: number;
      skipped: number;
      failed: number;
    };
    runs: Array<{
      runId: string;
      experimentId: string;
      conditionId: string;
      replicateIndex: number;
      seed: number;
      path: string;
      sha256: string;
    }>;
    failedRuns: Array<{ runId: string; experimentId: string; error?: string }>;
  };
  verification: { valid: boolean; errors: string[]; manifestSha256?: string } | null;
  conditionCounts: Record<string, number>;
  analysis: unknown | null;
  claims: unknown | null;
  runMetadataOmitted: boolean;
  totalRunMetadata: number;
}

export interface MetricDefinition {
  id: string;
  definitionVersion: string;
  construct: string;
  formula: string;
  unit: string;
  timeBasis: string;
  interpretationLimits: string;
}
