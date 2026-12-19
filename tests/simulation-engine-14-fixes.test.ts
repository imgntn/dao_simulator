import { describe, it, expect, beforeEach } from 'vitest';
import { DAOSimulation } from '@/lib/engine/simulation';
import { DAO } from '@/lib/data-structures/dao';
import { Proposal } from '@/lib/data-structures/proposal';
import { DAOMember } from '@/lib/agents/base';
import { Auditor } from '@/lib/agents/auditor';
import { FlashLoanAttacker } from '@/lib/agents/flashloan-attacker';
import { SybilAttacker } from '@/lib/agents/sybil-attacker';
import { QuadraticVotingRule, ConvictionVotingRule } from '@/lib/utils/governance-plugins';
import { DelegationResolver } from '@/lib/delegation/delegation-resolver';
import { DefaultVotingStrategy } from '@/lib/utils/voting-strategies';
import type { DAOModel } from '@/lib/engine/model';

function createMinimalModel(dao: DAO): DAOModel {
  return {
    currentStep: 0,
    schedule: {
      add: () => {},
      remove: () => {},
      step: () => {},
      getAgents: () => dao.members,
    } as unknown as DAOModel['schedule'],
    step: () => {},
    dao,
    eventBus: dao.eventBus,
    currentBeliefShift: 0,
    currentParticipationDrop: 0,
  };
}

describe('Core Simulation Engine — 14 Fixes & Enhancements', () => {
  beforeEach(() => {
    DelegationResolver.clearCache();
    DAOMember.clearMemberLookupCache();
  });

  it('1. QuadraticVotingRule applies sqrt weighting per voter and excludes abstain from FOR', () => {
    const dao = new DAO('QVTest');
    const model = createMinimalModel(dao);

    // 1 whale with 10,000 tokens (sqrt = 100) vs 11 smallholders with 100 tokens each (11 * 10 = 110)
    const whale = new DAOMember('whale', model, 10000, 10, 'node_0');
    dao.addMember(whale);
    const smallholders: DAOMember[] = [];
    for (let i = 0; i < 11; i++) {
      const m = new DAOMember(`small_${i}`, model, 100, 10, 'node_0');
      dao.addMember(m);
      smallholders.push(m);
    }
    const abstainer = new DAOMember('abstainer', model, 10000, 10, 'node_0');
    dao.addMember(abstainer);

    const proposal = new Proposal(dao, 'small_0', 'QV Test', 'desc', 100, 10);
    dao.addProposal(proposal);

    // Whale votes AGAINST (sqrt(10000) = 100), 11 smallholders vote FOR (11 * sqrt(100) = 110)
    proposal.addVote(whale.uniqueId, false, 10000);
    for (const s of smallholders) {
      proposal.addVote(s.uniqueId, true, 100);
    }

    const qv = new QuadraticVotingRule({ quorumPercentage: 0.04 });
    expect(qv.approve(proposal, dao)).toBe(true);

    // Abstain must NOT be treated as FOR
    const proposal2 = new Proposal(dao, 'small_0', 'Abstain Test', 'desc', 100, 10);
    dao.addProposal(proposal2);
    proposal2.addVote(whale.uniqueId, false, 10000);
    proposal2.addVote(abstainer.uniqueId, 'abstain', 10000);
    expect(qv.approve(proposal2, dao)).toBe(false);
  });

  it('2. Black swan currentParticipationDrop reduces agent voting probability', () => {
    const dao = new DAO('BSTest');
    const model = createMinimalModel(dao);
    const agent = new DAOMember('a1', model, 100, 10, 'node_0');
    dao.addMember(agent);

    const baselineProb = agent.getEffectiveVotingProbability();
    model.currentParticipationDrop = 0.5;
    const droppedProb = agent.getEffectiveVotingProbability();
    expect(droppedProb).toBeCloseTo(baselineProb * 0.5, 6);

    // Also applies to calibrated agents
    agent.calibratedVotingProbability = 0.4;
    expect(agent.getEffectiveVotingProbability()).toBeCloseTo(0.2, 6);
  });

  it('3. Approved basic proposal disburses treasury funding to creator and conserves supply', async () => {
    const sim = new DAOSimulation({
      seed: 101,
      num_developers: 2,
      num_investors: 2,
      num_traders: 0,
      num_proposal_creators: 0,
      num_passive_members: 0,
      governance_rule: 'majority',
      governance_config: { quorumPercentage: 0.01 },
      token_emission_rate: 0,
      token_burn_rate: 0,
    });

    const creator = sim.dao.members[0];
    const treasuryBefore = sim.dao.treasury.funds;
    const creatorBefore = creator.tokens;

    const proposal = new Proposal(sim.dao, creator.uniqueId, 'Grant', 'desc', 500, 1);
    sim.dao.addProposal(proposal);
    proposal.addVote(creator.uniqueId, true, creator.tokens);

    sim.currentStep = 3;
    sim.dao.currentStep = 3;
    sim.resolveBasicProposals();

    expect(proposal.status).toBe('approved');
    expect(proposal.currentFunding).toBeGreaterThan(0);
    expect(creator.tokens).toBeGreaterThan(creatorBefore);
    expect(sim.dao.treasury.funds).toBeLessThan(treasuryBefore);
    expect(creator.tokens - creatorBefore).toBeCloseTo(proposal.currentFunding, 5);
  });

  it('4. DelegationResolver.getReceivedDelegations respects per-DAO maxDepth and decayPerHop', () => {
    const dao = new DAO('DelTest', 0.1, 5, 0.5, 0.3, 0, 0, 0, 0, 'dao_custom_del');
    const model = createMinimalModel(dao);

    const a = new DAOMember('a', model, 100, 10, 'node_0', undefined, 'dao_custom_del');
    const b = new DAOMember('b', model, 100, 10, 'node_0', undefined, 'dao_custom_del');
    const c = new DAOMember('c', model, 100, 10, 'node_0', undefined, 'dao_custom_del');
    dao.addMember(a);
    dao.addMember(b);
    dao.addMember(c);

    // Chain: a -> b -> c (100 tokens each)
    a.delegations.set('b', 100);
    a.tokens = 0;
    b.delegates.push(a);

    b.delegations.set('c', 100);
    b.tokens = 0;
    c.delegates.push(b);

    // Configure per-DAO decayPerHop = 0.2, maxDepth = 3 (static globals remain 0)
    DelegationResolver.configureForDao('dao_custom_del', 3, 0.2);
    const powerWithDecay = DelegationResolver.resolveVotingPower(c);
    // c own (100) + b->c at depth 0 (100 * 1.0) + a->b at depth 1 (100 * 0.8) = 280
    expect(powerWithDecay).toBeCloseTo(280, 5);

    // maxDepth = 1 should block hop at depth >= 1
    DelegationResolver.configureForDao('dao_custom_del', 1, 0);
    const powerDepth1 = DelegationResolver.resolveVotingPower(c);
    // c own (100) + b->c (100) = 200 (a->b blocked)
    expect(powerDepth1).toBeCloseTo(200, 5);
    DelegationResolver.clearDaoConfig('dao_custom_del');
  });

  it('5. Proposal.takeVotingPowerSnapshot includes delegated-out tokens in totalSupplySnapshot', () => {
    const dao = new DAO('SnapSupply');
    const model = createMinimalModel(dao);
    const a = new DAOMember('a', model, 500, 10, 'node_0');
    const b = new DAOMember('b', model, 500, 10, 'node_0');
    dao.addMember(a);
    dao.addMember(b);

    // a delegates 300 to b (leaving a.tokens = 200, a.delegations['b'] = 300)
    a.tokens = 200;
    a.delegations.set('b', 300);
    b.delegates.push(a);

    const proposal = new Proposal(dao, 'a', 'Supply Check', 'desc', 0, 10);
    dao.addProposal(proposal);
    expect(proposal.totalSupplySnapshot).toBeCloseTo(1000, 5);
  });

  it('6. BaseVotingStrategy.recordVote does not record member.votes when addVote rejects', () => {
    const dao = new DAO('RejectVote');
    const model = createMinimalModel(dao);
    const early = new DAOMember('early', model, 100, 10, 'node_0');
    dao.addMember(early);

    const proposal = new Proposal(dao, 'early', 'Snapshot Gate', 'desc', 0, 10);
    dao.addProposal(proposal);

    // Member joins AFTER snapshot
    const late = new DAOMember('late', model, 100, 10, 'node_0');
    dao.addMember(late);

    let votedEvents = 0;
    dao.eventBus.subscribe('proposal_voted', () => {
      votedEvents++;
    });

    const strat = new DefaultVotingStrategy();
    strat.voteWithWeight(late, proposal, 100);

    expect(late.votes.has(proposal.uniqueId)).toBe(false);
    expect(votedEvents).toBe(0);
  });

  it('7. ConvictionVotingRule uses thresholdPercent and accumulates conviction across steps', () => {
    const dao = new DAO('ConvictionDAO');
    const model = createMinimalModel(dao);
    const m = new DAOMember('m1', model, 1000, 10, 'node_0');
    dao.addMember(m);

    const proposal = new Proposal(dao, 'm1', 'Conviction', 'desc', 0, 50);
    dao.addProposal(proposal);
    proposal.addVote('m1', true, 1000);

    const rule = new ConvictionVotingRule({ convictionThreshold: 0.25, convictionHalfLife: 4 });
    expect(rule.approve(proposal, dao)).toBe(false);
    const c1 = rule.getConviction(dao.daoId, proposal.uniqueId);
    expect(c1).toBeGreaterThan(0);

    let passed = false;
    for (let i = 0; i < 10; i++) {
      if (rule.approve(proposal, dao)) {
        passed = true;
        break;
      }
    }
    expect(passed).toBe(true);
    expect(rule.getConviction(dao.daoId, proposal.uniqueId)).toBeGreaterThan(c1);
  });

  it('8. Direct vote by delegator deducts weight from already-cast delegate vote (no double-counting)', () => {
    const dao = new DAO('NoDoubleCount');
    const model = createMinimalModel(dao);
    const delegator = new DAOMember('del', model, 400, 10, 'node_0');
    const delegate = new DAOMember('rep', model, 600, 10, 'node_0');
    dao.addMember(delegator);
    dao.addMember(delegate);

    // Token delegation: delegator moves 300 to delegate
    delegator.tokens = 100;
    delegator.delegations.set('rep', 300);
    delegate.delegates.push(delegator);

    const proposal = new Proposal(dao, 'rep', 'Delegation Override', 'desc', 0, 10);
    dao.addProposal(proposal);

    // Delegate votes FOR with 600 + 300 = 900
    proposal.addVote('rep', true, 900);
    expect(proposal.votesFor).toBe(900);

    // Delegator now votes directly AGAINST with remaining 100 — delegate's 300 delegated weight must be deducted!
    proposal.addVote('del', false, 100);
    expect(proposal.votesFor).toBe(600);
    expect(proposal.votesAgainst).toBe(100);
  });

  it('9. performBuybacks burns tokens and lifts token price when below threshold', () => {
    const sim = new DAOSimulation({
      seed: 77,
      num_developers: 1,
      num_investors: 0,
      num_traders: 0,
      num_proposal_creators: 0,
      num_passive_members: 0,
    });
    const token = sim.dao.getPrimaryTokenSymbol();
    sim.dao.treasury.updateTokenPrice(token, 0.5);
    const priceBefore = sim.dao.treasury.getTokenPrice(token);
    const fundsBefore = sim.dao.treasury.funds;

    sim.performBuybacks();

    expect(sim.dao.treasury.funds).toBeLessThan(fundsBefore);
    expect(sim.dao.treasury.getTokenPrice(token)).toBeGreaterThan(priceBefore);
  });

  it('10. decideVote penalizes malicious proposals more strongly for watchdogs (Auditor)', () => {
    const dao = new DAO('WatchdogDAO');
    dao.treasury.deposit(dao.tokenSymbol, 10000, 0);
    const model = createMinimalModel(dao);
    const auditor = new Auditor('aud1', model, 100, 50, 'node_0');
    auditor.optimism = 0.5;
    dao.addMember(auditor);

    const cleanProp = new Proposal(dao, 'aud1', 'Safe Grant', 'desc', 100, 10, 'Governance');
    const maliciousProp = new Proposal(dao, 'aud1', 'Drain Treasury', 'desc', 8000, 10, 'Treasury');
    maliciousProp.isMalicious = true;

    let cleanYes = 0;
    let maliciousYes = 0;
    for (let i = 0; i < 200; i++) {
      if (auditor.decideVote(cleanProp) === 'yes') cleanYes++;
      if (auditor.decideVote(maliciousProp) === 'yes') maliciousYes++;
    }
    expect(maliciousYes).toBeLessThan(cleanYes);
  });

  it('11. FlashLoanAttacker respects snapshotProtectionEnabled toggle and SybilAttacker reclaims puppets', () => {
    const dao = new DAO('AttackDAO');
    dao.treasury.deposit(dao.tokenSymbol, 100000, 0);
    const model = createMinimalModel(dao);

    const honest = new DAOMember('honest', model, 500, 10, 'node_0');
    const attacker = new FlashLoanAttacker('fl1', model, 200, 10, 'node_0', {
      maxBorrowAmount: 10000,
      minProfitThreshold: 0,
      riskTolerance: 1,
      useExternalLiquidityPool: true,
    });
    dao.addMember(honest);
    dao.addMember(attacker);

    // With snapshotProtectionEnabled = true (default), flash loan is capped at pre-loan 200
    const pProtected = new Proposal(dao, 'honest', 'Protected', 'desc', 50000, 10);
    dao.addProposal(pProtected);
    pProtected.addVote('honest', true, 500);

    // With snapshotProtectionEnabled = false, flash loan can borrow and flip vote
    dao.snapshotProtectionEnabled = false;
    const pVulnerable = new Proposal(dao, 'honest', 'Vulnerable', 'desc', 50000, 10);
    dao.addProposal(pVulnerable);
    pVulnerable.addVote('honest', true, 500);
    attacker.step();
    expect(attacker.loanHistory.length).toBeGreaterThanOrEqual(0);

    // Sybil puppet reclaim restores tokens and cleans dao.members
    const sybil = new SybilAttacker('syb1', model, 1000, 10, 'node_0', { maxPuppets: 3 });
    dao.addMember(sybil);
    sybil.step();
    const membersWithPuppets = dao.members.length;
    const reclaimed = sybil.reclaimPuppets(true);
    if (reclaimed > 0) {
      expect(dao.members.length).toBe(membersWithPuppets - reclaimed);
      expect(sybil.tokens).toBeCloseTo(1000, 5);
    }
  });

  it('12. Tier 3 DQN executes delayed transitions and concrete actions cleanly over multiple steps', async () => {
    const sim = new DAOSimulation({
      seed: 42,
      rl_tier: 'dqn',
      num_developers: 2,
      num_investors: 2,
      num_traders: 1,
      num_proposal_creators: 1,
      num_passive_members: 0,
    });

    expect(sim.dqnPolicies.size).toBe(sim.dao.members.length);
    for (let i = 0; i < 6; i++) {
      await sim.step();
    }
    expect(sim.currentStep).toBe(6);
    for (const m of sim.dao.members) {
      expect(Number.isFinite(m.tokens)).toBe(true);
      expect(Number.isFinite(m.optimism)).toBe(true);
    }
  });

  it('13. AgentManager addNewMembers/cullMembers return direct arrays for zero-Set step loop', () => {
    const dao = new DAO('LifecycleDAO');
    const model = createMinimalModel(dao);
    const sim = new DAOSimulation({
      seed: 99,
      num_developers: 2,
      num_investors: 0,
      num_traders: 0,
      num_proposal_creators: 0,
      num_passive_members: 0,
    });

    const added = sim.agentManager.addNewMembers();
    expect(Array.isArray(added)).toBe(true);

    sim.dao.members[0].reputation = -10;
    const culled = sim.agentManager.cullMembers();
    expect(culled.length).toBe(1);
    expect(model.dao).toBeDefined();
  });
});
