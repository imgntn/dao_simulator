'use client';

import { useState, useCallback, useEffect } from 'react';
import { useSimulationStore } from '@/lib/browser/simulation-store';
import { useAnalytics } from '@/components/analytics/AnalyticsProvider';
import { ANALYTICS_EVENTS } from '@/lib/analytics/events';
import type { BrowserSimConfig } from '@/lib/browser/worker-protocol';

const DEFAULT_CONFIG: Partial<BrowserSimConfig> = {
  daoId: 'aave',
  seed: 42,
  stepsPerSecond: 10,
  totalSteps: 720,
  forumEnabled: true,
  blackSwanEnabled: false,
};

function parseClampedInt(raw: string | null, min: number, max: number): number | undefined {
  if (!raw) return undefined;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return undefined;
  return Math.max(min, Math.min(max, n));
}

function parseClampedFloat(raw: string | null, min: number, max: number): number | undefined {
  if (!raw) return undefined;
  const n = Number.parseFloat(raw);
  if (!Number.isFinite(n)) return undefined;
  return Math.max(min, Math.min(max, n));
}

/** Encode non-default config values to URL search params */
export function encodeConfig(config: BrowserSimConfig): string {
  const params = new URLSearchParams();

  if (config.daoId !== DEFAULT_CONFIG.daoId) params.set('dao', config.daoId);
  if (config.seed !== undefined && config.seed !== DEFAULT_CONFIG.seed) params.set('seed', String(config.seed));
  if (config.stepsPerSecond !== DEFAULT_CONFIG.stepsPerSecond) params.set('speed', String(config.stepsPerSecond));
  if (config.totalSteps !== DEFAULT_CONFIG.totalSteps) params.set('steps', String(config.totalSteps));
  if (config.governanceRule) params.set('gov', config.governanceRule);
  if (config.governanceQuorumPercentage !== undefined) params.set('quorum', String(config.governanceQuorumPercentage));
  if (config.votingMechanism && config.votingMechanism !== 'standard') params.set('mech', config.votingMechanism);
  if (config.votePowerCapFraction !== undefined && config.votePowerCapFraction > 0) params.set('cap', String(config.votePowerCapFraction));
  if (config.delegationDecayPerHop !== undefined && config.delegationDecayPerHop > 0) params.set('decay', String(config.delegationDecayPerHop));
  if (config.useRealGovernance !== undefined) params.set('realgov', config.useRealGovernance ? '1' : '0');
  if (config.learningEnabled) params.set('rl', '1');
  if (config.rlTier && config.rlTier !== 'tabular') params.set('rltier', config.rlTier);
  if (config.forumEnabled === false) params.set('forum', '0');
  if (config.blackSwanEnabled === true) params.set('swan', '1');
  if (config.blackSwanFrequency !== undefined && config.blackSwanFrequency !== 2) params.set('swanfreq', String(config.blackSwanFrequency));

  return params.toString();
}

/** Decode URL search params to validated partial config */
export function decodeConfigFromURL(search?: string): Partial<BrowserSimConfig> {
  const queryString = search ?? (typeof window !== 'undefined' ? window.location.search : '');
  if (!queryString) return {};
  const params = new URLSearchParams(queryString);
  const config: Partial<BrowserSimConfig> = {};

  const dao = params.get('dao');
  if (dao && /^[a-z0-9_-]{1,40}$/i.test(dao)) config.daoId = dao;

  const seed = parseClampedInt(params.get('seed'), 0, 2_147_483_647);
  if (seed !== undefined) config.seed = seed;

  const speed = parseClampedInt(params.get('speed'), 1, 60);
  if (speed !== undefined) config.stepsPerSecond = speed;

  const steps = parseClampedInt(params.get('steps'), 10, 10_000);
  if (steps !== undefined) config.totalSteps = steps;

  const gov = params.get('gov');
  if (gov && /^[a-z0-9_-]{1,40}$/i.test(gov)) config.governanceRule = gov;

  const quorum = parseClampedFloat(params.get('quorum'), 0.01, 1);
  if (quorum !== undefined) config.governanceQuorumPercentage = quorum;

  const mech = params.get('mech');
  if (mech === 'standard' || mech === 'ranked_choice' || mech === 'futarchy') {
    config.votingMechanism = mech;
  }

  const cap = parseClampedFloat(params.get('cap'), 0, 1);
  if (cap !== undefined) config.votePowerCapFraction = cap;

  const decay = parseClampedFloat(params.get('decay'), 0, 0.9);
  if (decay !== undefined) config.delegationDecayPerHop = decay;

  const realgov = params.get('realgov');
  if (realgov === '1') config.useRealGovernance = true;
  if (realgov === '0') config.useRealGovernance = false;

  if (params.get('rl') === '1') config.learningEnabled = true;
  const rltier = params.get('rltier');
  if (rltier === 'tabular' || rltier === 'dqn') config.rlTier = rltier;

  if (params.get('forum') === '0') config.forumEnabled = false;
  if (params.get('swan') === '1') config.blackSwanEnabled = true;

  const swanfreq = parseClampedInt(params.get('swanfreq'), 1, 1000);
  if (swanfreq !== undefined) config.blackSwanFrequency = swanfreq;

  return config;
}

export function ShareButton() {
  const config = useSimulationStore(s => s.config);
  const [copied, setCopied] = useState(false);
  const { trackEvent } = useAnalytics();

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const handleShare = useCallback(async () => {
    const query = encodeConfig(config);
    const url = `${window.location.origin}${window.location.pathname}${query ? `?${query}` : ''}`;

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      trackEvent(ANALYTICS_EVENTS.SHARE_CONFIG);
    } catch {
      const input = document.createElement('input');
      input.value = url;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
    }
  }, [config, trackEvent]);

  return (
    <button
      type="button"
      onClick={handleShare}
      className="px-2.5 py-1 rounded border border-[var(--sim-border)] text-xs text-[var(--sim-text-muted)] hover:text-[var(--sim-accent)] hover:border-[var(--sim-accent)] transition-colors"
      title="Copy shareable permalink URL for this scenario"
    >
      {copied ? 'Copied!' : 'Share'}
    </button>
  );
}
