'use client';

import type { BrowserSimConfig } from '@/lib/browser/worker-protocol';
import type { CampaignRecord } from './EvidenceTypes';

export function CampaignHeader({
  campaign,
  onExploreCondition,
}: {
  campaign: CampaignRecord;
  onExploreCondition?: (overrides: Partial<BrowserSimConfig>, autoStart?: boolean) => void;
}) {
  const { manifest, verification } = campaign;
  const status = verification?.valid ? 'Verified' : verification ? 'Verification failed' : 'Not checked';
  return (
    <section className="evidence-card p-4">
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <h2 className="font-mono text-sm break-all">{manifest.campaignId}</h2>
          <p className="text-xs text-[var(--sim-text-muted)]">{campaign.path}</p>
        </div>
        <div className="flex items-center gap-2">
          {onExploreCondition && (
            <button
              type="button"
              onClick={() => {
                const sampleRun = manifest.runs?.[0];
                const cond = sampleRun?.conditionId ?? '';
                const rule = cond.includes('quadratic')
                  ? 'quadratic'
                  : cond.includes('conviction')
                    ? 'conviction'
                    : cond.includes('supermajority')
                      ? 'supermajority'
                      : 'majority';
                onExploreCondition({ seed: sampleRun?.seed ?? 42, governanceRule: rule }, true);
              }}
              className="evidence-button text-[11px]"
            >
              Explore in Sanctum →
            </button>
          )}
          <span className="text-xs font-semibold" style={{ color: verification?.valid ? '#4ade80' : '#f87171' }}>
            {status}
          </span>
        </div>
      </div>
      <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-2 mt-4">
        {Object.entries(manifest.accounting).map(([key, value]) => (
          <div key={key} className="rounded border border-[var(--sim-border)] p-2">
            <div className="text-[9px] uppercase text-[var(--sim-text-muted)]">{key}</div>
            <div className="font-mono text-sm">{value}</div>
          </div>
        ))}
      </div>
      <dl className="grid md:grid-cols-[9rem_1fr] gap-x-3 gap-y-1 text-[10px] mt-4">
        <dt>Commit</dt>
        <dd className="font-mono break-all">
          {manifest.provenance.gitCommit}
          {manifest.provenance.gitDirty ? ' (dirty)' : ''}
        </dd>
        <dt>Configuration</dt>
        <dd className="font-mono break-all">{manifest.provenance.configSha256}</dd>
        <dt>Dependencies</dt>
        <dd className="font-mono break-all">{manifest.provenance.lockfileSha256}</dd>
        <dt>Campaign identity</dt>
        <dd className="font-mono break-all">{manifest.identitySha256}</dd>
        <dt>RNG / Workers</dt>
        <dd className="font-mono">
          {manifest.provenance.rngAlgorithm} v{manifest.provenance.rngSchemaVersion} · {manifest.provenance.workerCount} workers
        </dd>
      </dl>
    </section>
  );
}
