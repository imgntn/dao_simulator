import { DQNMixin, type DQNConfig } from './dqn-mixin';

export type RLTierMode = 'tabular' | 'dqn';

/**
 * Bridge connecting Tier 3 Deep Q-Network (DQN) into DAOSimulation when
 * `rl_tier: 'dqn'` is selected. Uses a compact 6-feature continuous state
 * (price ratio, treasury ratio, gini, participation, optimism, token share)
 * and 3 discrete governance/market actions.
 */
export function createDQNPolicyForAgent(
  overrides: Partial<DQNConfig> = {}
): DQNMixin {
  return new DQNMixin(6, ['vote_for', 'vote_against', 'abstain'], {
    learningRate: 0.002,
    discountFactor: 0.95,
    explorationRate: 0.25,
    batchSize: 16,
    trainInterval: 4,
    replayBufferSize: 500,
    ...overrides,
  });
}
