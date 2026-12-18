import { DQNMixin, type DQNConfig } from './dqn-mixin';
import { PolicyGradientMixin } from './policy-gradient';
import { HierarchicalRLMixin } from './hierarchical-rl';
import { OpponentModel } from './opponent-model';
import { SharedLearningCoordinator } from './shared-learning';

export type RLTierMode = 'tabular' | 'dqn';

/**
 * Unified Tier 3 RL entry point bridging DQN, Policy Gradient, Hierarchical RL,
 * Opponent Modeling, and Shared Experience pools into the engine.
 */
export {
  DQNMixin,
  PolicyGradientMixin,
  HierarchicalRLMixin,
  OpponentModel,
  SharedLearningCoordinator,
};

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
