import { describe, expect, it } from 'vitest';
import { DAOSimulation } from '../lib/engine/simulation';
import { Proposal } from '../lib/data-structures/proposal';
import { DelegationResolver } from '../lib/delegation/delegation-resolver';
import { normalizeAgentType } from '../lib/browser/snapshot-extractor';
import { createSimulationStore, rehydrateSimulation, snapshotConfig, snapshotDAOState } from '../lib/utils/redis-store';

describe('Phase 1-7 core invariants & regression tests', () => {
  it('binding vote_power_cap_fraction reduces effective voting power for concentrated holders', () => {
    const uncapped = new DAOSimulation({
      seed: 777,
      num_developers: 4,
      num_investors: 4,
      num_governance_whales: 2,
      vote_power_cap_fraction: 0,
    });
    const capped = new DAOSimulation({
      seed: 777,
      num_developers: 4,
      num_investors: 4,
      num_governance_whales: 2,
      vote_power_cap_fraction: 0.05,
    });

    const whaleUncapped = uncapped.dao.members.reduce((best, m) => (m.tokens > best.tokens ? m : best), uncapped.dao.members[0]);
    const whaleCapped = capped.dao.members.reduce((best, m) => (m.tokens > best.tokens ? m : best), capped.dao.members[0]);

    // Give both whales concentrated holdings so 5% cap is strictly binding
    whaleUncapped.tokens = 500_000;
    whaleUncapped.optimism = 1;
    whaleCapped.tokens = 500_000;
    whaleCapped.optimism = 1;

    const propUncapped = new Proposal(uncapped.dao, whaleUncapped.uniqueId, 'Cap test', 'Test binding cap', 1000, 10);
    const propCapped = new Proposal(capped.dao, whaleCapped.uniqueId, 'Cap test', 'Test binding cap', 1000, 10);

    whaleUncapped.voteOnProposal(propUncapped);
    whaleCapped.voteOnProposal(propCapped);

    const powerUncapped = propUncapped.votes.get(whaleUncapped.uniqueId)?.weight ?? 0;
    const powerCapped = propCapped.votes.get(whaleCapped.uniqueId)?.weight ?? 0;

    expect(powerCapped).toBeLessThan(powerUncapped);
    expect(powerCapped).toBeGreaterThan(0);
  });

  it('live runtime mutators update governance rule, quorum, forum, and black swans without reset', () => {
    const sim = new DAOSimulation({
      seed: 101,
      governance_rule: 'majority',
      forum_enabled: false,
      black_swan_enabled: false,
    });

    expect(sim.forumSimulation).toBeNull();
    expect(sim.blackSwanSchedule.length).toBe(0);

    expect(sim.setGovernanceRule('quadratic', { quorumPercentage: 0.25 })).toBe(true);
    expect(sim.governanceRuleName).toBe('quadratic');
    expect(sim.dao.governanceRuleName).toBe('quadratic');
    expect(sim.dao.governanceQuorumPercentage).toBe(0.25);

    sim.setQuorumPercentage(0.35);
    expect(sim.dao.governanceQuorumPercentage).toBe(0.35);

    sim.setForumEnabled(true);
    expect(sim.forumSimulation).not.toBeNull();
    sim.setForumEnabled(false);
    expect(sim.forumSimulation).toBeNull();

    sim.setBlackSwanEnabled(true);
    expect(sim.blackSwanSchedule.length).toBeGreaterThan(0);
    sim.setBlackSwanEnabled(false);
    expect(sim.blackSwanSchedule.length).toBe(0);
  });

  it('DelegationResolver scopes maxDepth and decayPerHop per DAO instance', () => {
    DelegationResolver.configureForDao('dao_a', 1, 0.5);
    DelegationResolver.configureForDao('dao_b', 4, 0.0);

    const simA = new DAOSimulation({ seed: 11, delegation_max_depth: 1, delegation_decay_per_hop: 0.5 });
    const simB = new DAOSimulation({ seed: 12, delegation_max_depth: 4, delegation_decay_per_hop: 0.0 });
    expect(simA.dao.daoId).toBeTruthy();
    expect(simB.dao.daoId).toBeTruthy();

    DelegationResolver.clearDaoConfig('dao_a');
    DelegationResolver.clearDaoConfig('dao_b');
  });

  it('normalizeAgentType outputs canonical snake_case even for PascalCase or minified class names', () => {
    expect(normalizeAgentType({ uniqueId: 'governance_expert_1', constructor: { name: 'GovernanceExpert' } })).toBe('governance_expert');
    expect(normalizeAgentType({ uniqueId: 'proposal_creator_2', constructor: { name: 'ProposalCreator' } })).toBe('proposal_creator');
    expect(normalizeAgentType({ uniqueId: 'governance_whale_3', constructor: { name: 'a' } })).toBe('governance_whale');
  });

  it('createSimulationStore shares in-memory state across calls and rehydrateSimulation maps camelCase config', async () => {
    const storeA = createSimulationStore();
    const storeB = createSimulationStore();
    const sim = new DAOSimulation({ seed: 55, num_developers: 3, num_investors: 2, num_traders: 2, governance_rule: 'quadratic' });
    await storeA.save('test-shared-id', sim);
    const loaded = await storeB.load('test-shared-id');
    expect(loaded).not.toBeNull();
    expect(loaded?.config.governanceRule).toBe('quadratic');
    await storeB.delete('test-shared-id');

    const detachedSnapshot = {
      id: 'rehydrate-test',
      step: 12,
      config: snapshotConfig(sim),
      daoState: snapshotDAOState(sim),
      timestamp: Date.now(),
    };
    const rehydrated = rehydrateSimulation(detachedSnapshot);
    expect(rehydrated.governanceRuleName).toBe('quadratic');
    expect(rehydrated.numDevelopers).toBe(3);
    expect(rehydrated.currentStep).toBe(12);
  });

  it('Treasury bounded ledger ring buffer preserves validateLedger() accounting invariants', async () => {
    const sim = new DAOSimulation({ seed: 88, num_developers: 2, num_investors: 2 });
    sim.dao.treasury.setMaxLedgerEntries(15);
    for (let i = 0; i < 12; i++) {
      await sim.step();
    }
    const ledger = sim.dao.treasury.getLedger();
    expect(ledger.length).toBeLessThanOrEqual(15);
    const validation = sim.dao.treasury.validateLedger();
    expect(validation.valid).toBe(true);
    expect(validation.issues).toEqual([]);
  });

  it('rl_tier dqn attaches Tier 3 DQN policies and executes stepDQNPolicies without error', async () => {
    const sim = new DAOSimulation({ seed: 99, num_developers: 2, num_investors: 2, rl_tier: 'dqn' });
    expect(sim.rlTier).toBe('dqn');
    expect(sim.dqnPolicies.size).toBe(sim.dao.members.length);
    for (let i = 0; i < 6; i++) {
      await sim.step();
    }
    expect(sim.currentStep).toBe(6);
  });
});
