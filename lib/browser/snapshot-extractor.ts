/**
 * Snapshot Extractor
 *
 * Lightweight read of DAOSimulation state into a serializable DTO
 * for postMessage transfer to the main thread.
 */

import type { DAOSimulation } from '../engine/simulation';
import type { DAOMember } from '../agents/base';
import type {
  SimulationSnapshot,
  AgentSnapshot,
  ProposalSnapshot,
  BlackSwanSnapshot,
  SimulationEvent,
  LearningMetricsSnapshot,
  GovernanceExtrasSnapshot,
} from './worker-protocol';

/** Per-agent token history ring buffer (kept in worker scope) */
const tokenHistories = new Map<string, number[]>();
const lastVoteCache = new Map<string, { size: number; lastVote: boolean | null }>();
const TOKEN_HISTORY_SIZE = 20;
const MAX_RESOLVED_PROPOSALS_IN_SNAPSHOT = 40;

/**
 * Normalize an agent's class/role name to canonical snake_case so lookups in
 * visual-layout-worker and UI remain consistent even when class names are
 * PascalCase or minified in production bundles.
 */
export function normalizeAgentType(member: {
  uniqueId: string;
  constructor?: { name?: string };
  agentType?: string;
}): string {
  if (typeof member.agentType === 'string' && member.agentType.length > 0) {
    return member.agentType;
  }
  const raw = member.constructor?.name ?? '';
  // If minified (1-2 chars), infer from uniqueId prefix (e.g. "developer_0", "governance_whale_1")
  if (raw.length <= 2) {
    const inferred = member.uniqueId.replace(/_\d+$/, '').replace(/^custom_/i, '');
    if (inferred.length > 0) return inferred.toLowerCase();
  }
  return raw
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .toLowerCase();
}

export function recordTokenHistory(members: DAOMember[]): void {
  const activeIds = new Set<string>();
  for (const m of members) {
    activeIds.add(m.uniqueId);
    let hist = tokenHistories.get(m.uniqueId);
    if (!hist) {
      hist = [];
      tokenHistories.set(m.uniqueId, hist);
    }
    hist.push(m.tokens);
    if (hist.length > TOKEN_HISTORY_SIZE) {
      hist.shift();
    }
  }
  // Prune departed agents to keep memory bounded
  if (tokenHistories.size > activeIds.size + 32) {
    for (const id of tokenHistories.keys()) {
      if (!activeIds.has(id)) {
        tokenHistories.delete(id);
      }
    }
  }
}

export function clearTokenHistories(): void {
  tokenHistories.clear();
  lastVoteCache.clear();
}

/**
 * Extract a snapshot from the current simulation state.
 * Designed to be fast — no deep cloning, bounded payload size.
 */
export function extractSnapshot(
  sim: DAOSimulation,
  recentEvents: SimulationEvent[]
): SimulationSnapshot {
  const dao = sim.dao;
  const members = dao.members;
  const proposals = dao.proposals;

  // Record token histories and prune departed agents
  recordTokenHistory(members as unknown as DAOMember[]);

  // Agent snapshots + delegation/learning rollups in one pass
  let activeDelegations = 0;
  const agents: AgentSnapshot[] = members.map(m => {
    const delegateTo = m.representative?.uniqueId ?? null;
    if (delegateTo) activeDelegations++;
    return {
      id: m.uniqueId,
      type: normalizeAgentType(m as unknown as { uniqueId: string; constructor?: { name?: string }; agentType?: string }),
      tokens: m.tokens,
      reputation: m.reputation,
      optimism: m.optimism,
      stakedTokens: m.stakedTokens,
      oppositionBias: m.oppositionBias,
      lastVote: getLastVote(m),
      voterFatigue: m.voterFatigue,
      lastVoteStep: m.lastVoteStep,
      delegateTo,
      totalVotesCast: m.votes.size,
      tokenHistory: tokenHistories.get(m.uniqueId) ?? [],
    };
  });

  // Bounded proposal snapshots: all open proposals + most recent resolved proposals
  const openProposals: ProposalSnapshot[] = [];
  const resolvedProposals: ProposalSnapshot[] = [];
  for (const p of proposals) {
    const dto: ProposalSnapshot = {
      id: p.uniqueId,
      status: p.status,
      votesFor: p.votesFor,
      votesAgainst: p.votesAgainst,
      type: p.type,
      creationStep: p.creationTime,
      fundingGoal: p.fundingGoal,
      totalVoters: p.votes.size,
    };
    if (p.status === 'open') {
      openProposals.push(dto);
    } else {
      resolvedProposals.push(dto);
    }
  }
  const proposalSnapshots = [
    ...openProposals,
    ...resolvedProposals.slice(-MAX_RESOLVED_PROPOSALS_IN_SNAPSHOT),
  ];

  // Black swan state
  const blackSwan: BlackSwanSnapshot = {
    active: sim.activeBlackSwans.length > 0,
    count: sim.activeBlackSwans.length,
    severity: sim.activeBlackSwans.reduce((max, e) => Math.max(max, e.severity), 0),
    category: sim.activeBlackSwans[0]?.category ?? null,
    name: sim.activeBlackSwans[0]?.name ?? null,
  };

  // Aggregate metrics from data collector
  const lastEntry = getLastDataEntry(sim);
  const learningMetrics = extractLearningMetrics(sim);
  const governanceExtras = extractGovernanceExtras(sim, activeDelegations);

  // Token price
  const tokenPrice = dao.treasury.tokenPrices.get(dao.getPrimaryTokenSymbol()) ?? 1;
  const treasuryFunds = dao.treasury.funds;

  return {
    step: sim.currentStep,
    tokenPrice,
    treasuryFunds,
    memberCount: members.length,
    proposalCount: proposals.length,
    openProposalCount: openProposals.length,
    gini: lastEntry?.gini ?? 0,
    agents,
    proposals: proposalSnapshots,
    blackSwan,
    recentEvents,
    proposalsApproved: lastEntry?.proposalsApproved ?? 0,
    proposalsRejected: lastEntry?.proposalsRejected ?? 0,
    proposalsExpired: lastEntry?.proposalsExpired ?? 0,
    avgParticipationRate: lastEntry?.avgParticipationRate ?? 0,
    forumTopics: lastEntry?.forumTopics ?? 0,
    forumPosts: lastEntry?.forumPosts ?? 0,
    learningMetrics,
    governanceExtras,
  };
}

/** Get the last vote cast by a member (most recent proposal) */
function getLastVote(member: { uniqueId: string; votes: Map<string, { vote: boolean | 'abstain'; weight: number }> }): boolean | null {
  const cached = lastVoteCache.get(member.uniqueId);
  if (cached && cached.size === member.votes.size) {
    return cached.lastVote;
  }
  let lastVote: boolean | null = null;
  for (const [, v] of member.votes) {
    if (typeof v.vote === 'boolean') {
      lastVote = v.vote;
    }
  }
  lastVoteCache.set(member.uniqueId, { size: member.votes.size, lastVote });
  return lastVote;
}

function extractLearningMetrics(sim: DAOSimulation): LearningMetricsSnapshot | undefined {
  const dc = sim.dataCollector as unknown as {
    learningHistory?: Array<{
      agentCount?: number;
      avgReward?: number;
      avgExploration?: number;
      totalQTableSize?: number;
    }>;
  } | null;
  const hist = dc?.learningHistory;
  if (!hist || hist.length === 0) return undefined;
  const latest = hist[hist.length - 1];
  if (!latest || !latest.agentCount) return undefined;
  return {
    agentCount: latest.agentCount,
    avgReward: latest.avgReward ?? 0,
    avgExplorationRate: latest.avgExploration ?? 0,
    totalQTableEntries: latest.totalQTableSize ?? 0,
  };
}

function extractGovernanceExtras(
  sim: DAOSimulation,
  activeDelegations: number
): GovernanceExtrasSnapshot {
  const dao = sim.dao as unknown as {
    governanceRuleName?: string;
    timelock?: { queuedTransactions?: Map<string, unknown> };
    voteEscrow?: { getTotalLocked?: () => number };
    treasury?: { funds?: number };
  };
  const gp = (sim as unknown as {
    governanceProcessor?: {
      getStats?: () => {
        timelockQueued?: number;
        rageQuitCount?: number;
      };
    };
    useRealGovernance?: boolean;
    governanceRule?: {
      activeMarkets?: Map<string, { getYesPrice?: () => number; getNoPrice?: () => number; totalVolume?: number }>;
    };
  });

  const gpStats = gp.governanceProcessor?.getStats?.();
  const timelockQueueCount = gpStats?.timelockQueued ?? dao.timelock?.queuedTransactions?.size ?? 0;
  const rageQuitCount = gpStats?.rageQuitCount ?? 0;

  let veLockedRatio = 0;
  const totalLocked = dao.voteEscrow?.getTotalLocked?.() ?? 0;
  const totalSupply = sim.dao.members.reduce((sum, m) => sum + m.tokens + m.stakedTokens, 0);
  if (totalLocked > 0 && totalSupply > 0) {
    veLockedRatio = Math.min(1, totalLocked / (totalSupply + totalLocked));
  }

  let predictionMarket: GovernanceExtrasSnapshot['predictionMarket'];
  const markets = gp.governanceRule?.activeMarkets;
  if (markets && markets.size > 0) {
    const first = markets.values().next().value;
    if (first && typeof first.getYesPrice === 'function' && typeof first.getNoPrice === 'function') {
      predictionMarket = {
        yesPrice: first.getYesPrice(),
        noPrice: first.getNoPrice(),
        volume: first.totalVolume ?? 0,
      };
    }
  }

  return {
    governanceRule: dao.governanceRuleName ?? sim.governanceRuleName ?? 'majority',
    useRealGovernance: Boolean(gp.useRealGovernance),
    timelockQueueCount,
    rageQuitCount,
    veLockedRatio,
    activeDelegations,
    predictionMarket,
  };
}

/** Get the most recent data collector entry */
function getLastDataEntry(sim: DAOSimulation): {
  gini: number;
  proposalsApproved: number;
  proposalsRejected: number;
  proposalsExpired: number;
  avgParticipationRate: number;
  forumTopics: number;
  forumPosts: number;
} | null {
  const dc = sim.dataCollector;
  if (!dc) return null;

  const last = dc.getLatestStats();
  if (!last) return null;

  return {
    gini: last.gini ?? 0,
    proposalsApproved: last.proposalsApproved ?? 0,
    proposalsRejected: last.proposalsRejected ?? 0,
    proposalsExpired: last.proposalsExpired ?? 0,
    avgParticipationRate: last.avgParticipationRate ?? 0,
    forumTopics: last.forumTopics ?? 0,
    forumPosts: last.forumPosts ?? 0,
  };
}
