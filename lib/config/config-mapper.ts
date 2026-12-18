import type { DAOSimulationConfig } from '../engine/simulation';
import type { BrowserSimConfig } from '../browser/worker-protocol';
import type { SimulationConfigSnapshot } from '../types/simulation';

/**
 * Single canonical mapper from camelCase BrowserSimConfig to snake_case DAOSimulationConfig.
 * Eliminates field-mapping drift between Web Worker, Redis store, and UI presets.
 */
export function browserConfigToSimConfig(config: BrowserSimConfig): DAOSimulationConfig {
  const isDigitalTwin = Boolean(config.daoId && config.daoId !== 'generic');
  const simConfig: DAOSimulationConfig = {
    seed: config.seed,
    calibration_dao_id: config.daoId,
    calibration_use_real_governance: config.useRealGovernance ?? isDigitalTwin,
    forum_enabled: config.forumEnabled ?? true,
    collectionInterval: 1,
    eventLogging: false,
    exportCsv: false,
    checkpointInterval: 0,
    llm_enabled: false,
    llm_agent_mode: 'disabled' as const,
    num_llm_agents: 0,
    num_llm_reporters: 0,
    learning_enabled: config.learningEnabled ?? false,
    rl_tier: config.rlTier ?? 'tabular',
  };

  if (config.numDevelopers !== undefined) simConfig.num_developers = config.numDevelopers;
  if (config.numInvestors !== undefined) simConfig.num_investors = config.numInvestors;
  if (config.numTraders !== undefined) simConfig.num_traders = config.numTraders;
  if (config.numDelegators !== undefined) simConfig.num_delegators = config.numDelegators;
  if (config.numProposalCreators !== undefined) simConfig.num_proposal_creators = config.numProposalCreators;
  if (config.numValidators !== undefined) simConfig.num_validators = config.numValidators;
  if (config.numPassiveMembers !== undefined) simConfig.num_passive_members = config.numPassiveMembers;
  if (config.numGovernanceExperts !== undefined) simConfig.num_governance_experts = config.numGovernanceExperts;
  if (config.numGovernanceWhales !== undefined) simConfig.num_governance_whales = config.numGovernanceWhales;
  if (config.numRiskManagers !== undefined) simConfig.num_risk_managers = config.numRiskManagers;
  if (config.numSpeculators !== undefined) simConfig.num_speculators = config.numSpeculators;
  if (config.numStakers !== undefined) simConfig.num_stakers = config.numStakers;

  if (config.votingMechanism === 'futarchy') {
    simConfig.governance_rule = 'futarchy';
    simConfig.voting_mechanism = 'futarchy';
  } else if (config.votingMechanism === 'ranked_choice') {
    simConfig.governance_rule = 'ranked_choice';
    simConfig.voting_mechanism = 'ranked_choice';
  } else if (config.governanceRule) {
    simConfig.governance_rule = config.governanceRule;
  }

  if (config.governanceQuorumPercentage !== undefined) {
    simConfig.governance_config = {
      ...simConfig.governance_config,
      quorumPercentage: config.governanceQuorumPercentage,
    };
  }
  if (config.votePowerQuadraticThreshold !== undefined) {
    simConfig.vote_power_quadratic_threshold = config.votePowerQuadraticThreshold;
  }
  if (config.votePowerCapFraction !== undefined) {
    simConfig.vote_power_cap_fraction = config.votePowerCapFraction;
  }
  if (config.delegationMaxDepth !== undefined) {
    simConfig.delegation_max_depth = config.delegationMaxDepth;
  }
  if (config.delegationDecayPerHop !== undefined) {
    simConfig.delegation_decay_per_hop = config.delegationDecayPerHop;
  }

  if (config.blackSwanEnabled !== undefined) {
    simConfig.black_swan_enabled = config.blackSwanEnabled;
  }
  if (config.blackSwanFrequency !== undefined) {
    simConfig.black_swan_frequency = config.blackSwanFrequency;
  }
  if (config.blackSwanSeverityScale !== undefined) {
    simConfig.black_swan_severity_scale = config.blackSwanSeverityScale;
  }
  if (config.scheduledBlackSwans?.length) {
    simConfig.black_swan_scheduled_events = config.scheduledBlackSwans;
    simConfig.black_swan_enabled = true;
  }

  return simConfig;
}

/**
 * Canonical mapper from persisted Redis/API SimulationConfigSnapshot to DAOSimulationConfig.
 */
export function snapshotConfigToSimConfig(
  cfg: SimulationConfigSnapshot | null | undefined
): DAOSimulationConfig {
  if (!cfg) return {};
  return {
    num_developers: cfg.numDevelopers,
    num_investors: cfg.numInvestors,
    num_traders: cfg.numTraders,
    governance_rule: cfg.governanceRule,
    token_emission_rate: cfg.tokenEmissionRate,
    token_burn_rate: cfg.tokenBurnRate,
    staking_interest_rate: cfg.stakingInterestRate,
    market_shock_frequency: cfg.marketShockFrequency,
    seed: cfg.seed,
  };
}
