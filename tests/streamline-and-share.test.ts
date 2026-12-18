import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { encodeConfig, decodeConfigFromURL } from '../components/simulation/ShareButton';
import { browserConfigToSimConfig, snapshotConfigToSimConfig } from '../lib/config/config-mapper';
import { SCENARIO_CATALOG, getScenarioById } from '../lib/browser/scenario-catalog';
import { POST as cityPost } from '../app/api/simulation/city/route';
import type { BrowserSimConfig } from '../lib/browser/worker-protocol';

describe('Canonical catalog, config mapper, permalink round-trip & DAOCity API', () => {
  it('ShareButton encodes and decodes all governance, RL, and shock parameters safely', () => {
    const original: BrowserSimConfig = {
      daoId: 'optimism',
      seed: 1234,
      stepsPerSecond: 20,
      totalSteps: 500,
      governanceRule: 'quadratic',
      governanceQuorumPercentage: 0.25,
      votingMechanism: 'futarchy',
      votePowerCapFraction: 0.15,
      delegationDecayPerHop: 0.2,
      useRealGovernance: true,
      learningEnabled: true,
      rlTier: 'dqn',
      forumEnabled: false,
      blackSwanEnabled: true,
      blackSwanFrequency: 5,
    };

    const query = encodeConfig(original);
    const decoded = decodeConfigFromURL(`?${query}`);

    expect(decoded.daoId).toBe('optimism');
    expect(decoded.seed).toBe(1234);
    expect(decoded.stepsPerSecond).toBe(20);
    expect(decoded.totalSteps).toBe(500);
    expect(decoded.governanceRule).toBe('quadratic');
    expect(decoded.governanceQuorumPercentage).toBe(0.25);
    expect(decoded.votingMechanism).toBe('futarchy');
    expect(decoded.votePowerCapFraction).toBe(0.15);
    expect(decoded.delegationDecayPerHop).toBe(0.2);
    expect(decoded.useRealGovernance).toBe(true);
    expect(decoded.learningEnabled).toBe(true);
    expect(decoded.rlTier).toBe('dqn');
    expect(decoded.forumEnabled).toBe(false);
    expect(decoded.blackSwanEnabled).toBe(true);
    expect(decoded.blackSwanFrequency).toBe(5);
  });

  it('decodeConfigFromURL guards against NaN, out-of-range, and invalid values', () => {
    const decoded = decodeConfigFromURL('?seed=notanumber&speed=9999&quorum=-5&mech=invalid&dao=bad/path');
    expect(decoded.seed).toBeUndefined();
    expect(decoded.stepsPerSecond).toBe(60);
    expect(decoded.governanceQuorumPercentage).toBe(0.01);
    expect(decoded.votingMechanism).toBeUndefined();
    expect(decoded.daoId).toBeUndefined();
  });

  it('browserConfigToSimConfig and snapshotConfigToSimConfig map canonical keys accurately', () => {
    const simCfg = browserConfigToSimConfig({
      daoId: 'arbitrum',
      seed: 77,
      stepsPerSecond: 10,
      totalSteps: 360,
      votingMechanism: 'ranked_choice',
      governanceQuorumPercentage: 0.22,
      votePowerCapFraction: 0.05,
      delegationMaxDepth: 3,
      delegationDecayPerHop: 0.1,
      learningEnabled: true,
      rlTier: 'dqn',
    });

    expect(simCfg.calibration_dao_id).toBe('arbitrum');
    expect(simCfg.calibration_use_real_governance).toBe(true);
    expect(simCfg.governance_rule).toBe('ranked_choice');
    expect(simCfg.voting_mechanism).toBe('ranked_choice');
    expect(simCfg.governance_config?.quorumPercentage).toBe(0.22);
    expect(simCfg.vote_power_cap_fraction).toBe(0.05);
    expect(simCfg.delegation_max_depth).toBe(3);
    expect(simCfg.delegation_decay_per_hop).toBe(0.1);
    expect(simCfg.learning_enabled).toBe(true);
    expect(simCfg.rl_tier).toBe('dqn');

    const rehydratedCfg = snapshotConfigToSimConfig({
      numDevelopers: 4,
      numInvestors: 5,
      numTraders: 3,
      governanceRule: 'quadratic',
      tokenEmissionRate: 10,
      tokenBurnRate: 2,
      stakingInterestRate: 0.05,
      marketShockFrequency: 50,
      seed: 99,
    });
    expect(rehydratedCfg.num_developers).toBe(4);
    expect(rehydratedCfg.governance_rule).toBe('quadratic');
    expect(rehydratedCfg.seed).toBe(99);
  });

  it('SCENARIO_CATALOG contains valid unique scenarios accessible by ID', () => {
    expect(SCENARIO_CATALOG.length).toBeGreaterThanOrEqual(5);
    const ids = new Set(SCENARIO_CATALOG.map(s => s.id));
    expect(ids.size).toBe(SCENARIO_CATALOG.length);
    expect(getScenarioById('whale-capture')?.patch.governanceRule).toBe('quadratic');
    expect(getScenarioById('futarchy-lab')?.patch.votingMechanism).toBe('futarchy');
  });

  it('POST /api/simulation/city executes a 3-DAO DAOCity federation preview', async () => {
    const req = new NextRequest('http://localhost/api/simulation/city', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ steps: 6, seed: 42 }),
    });
    const res = await cityPost(req);
    expect(res.status).toBe(200);
    const payload = await res.json();
    expect(payload.steps).toBe(6);
    expect(Array.isArray(payload.daos)).toBe(true);
    expect(payload.daos).toHaveLength(3);
    expect(payload.daos[0].members).toBeGreaterThan(0);
    expect(payload.daos[0].treasuryFunds).toBeGreaterThan(0);
  });
});
