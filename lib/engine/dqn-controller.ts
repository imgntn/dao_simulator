/**
 * Tier 3 DQN Policy Controller
 *
 * Extracted from DAOSimulation to keep RL policy inference and delayed
 * experience-replay transitions modular and independently testable.
 */

import type { DAO } from '../data-structures/dao';
import type { SimpleDataCollector } from './data-collector';
import type { DQNMixin } from '../agents/learning/dqn-mixin';
import * as constants from '../config/constants';

export interface DQNTransitionRecord {
  state: number[];
  action: number;
  wealthBefore: number;
}

export function stepDQNPolicies(
  dao: DAO,
  dataCollector: SimpleDataCollector | undefined,
  dqnPolicies: Map<string, DQNMixin>,
  lastTransitions: Map<string, DQNTransitionRecord>
): void {
  const price = dao.treasury.getTokenPrice(dao.tokenSymbol) || 1;
  const treasuryRatio = Math.min(2, dao.treasury.funds / Math.max(1, constants.INITIAL_TREASURY_FUNDING));
  const latest = dataCollector?.getLatestStats();
  const gini = latest?.gini ?? 0.4;
  const participation = latest?.avgParticipationRate ?? 0.3;
  const totalTokens = Math.max(1, dao.getTotalTokens());

  for (const member of dao.members) {
    const dqn = dqnPolicies.get(member.uniqueId);
    if (!dqn) continue;
    const wealthNow = member.tokens + member.stakedTokens;
    const state = [
      Math.min(5, price),
      treasuryRatio,
      gini,
      participation,
      member.optimism,
      Math.min(1, wealthNow / totalTokens),
    ];

    // Delayed transition update from previous step
    const prev = lastTransitions.get(member.uniqueId);
    if (prev) {
      const wealthDelta = (wealthNow - prev.wealthBefore) / Math.max(100, prev.wealthBefore);
      const clampedWealthReward = Math.max(-1, Math.min(1, wealthDelta * 5));
      const daoHealthReward = (treasuryRatio - 0.8) * 0.3 + participation * 0.4 - gini * 0.3;
      const reward = clampedWealthReward * 0.6 + daoHealthReward * 0.4;
      dqn.update(prev.state, prev.action, reward, state, false);
    }

    // Select and apply concrete agent-level action (0..4)
    const action = dqn.selectAction(state);
    if (action === 0) {
      member.optimism = Math.min(0.95, member.optimism + 0.02);
      member.oppositionBias = Math.max(0, member.oppositionBias - 0.02);
    } else if (action === 1) {
      member.optimism = Math.max(0.05, member.optimism - 0.02);
      member.oppositionBias = Math.min(0.8, member.oppositionBias + 0.02);
    } else if (action === 2 && member.tokens >= 50) {
      member.stakeTokens(member.tokens * 0.05, dao.tokenSymbol, 12);
    } else if (action === 3 && member.stakedTokens >= 25) {
      member.unstakeTokens(member.stakedTokens * 0.1, dao.tokenSymbol);
    }

    lastTransitions.set(member.uniqueId, {
      state,
      action,
      wealthBefore: member.tokens + member.stakedTokens,
    });
  }
}
