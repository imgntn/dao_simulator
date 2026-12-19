import type { BrowserSimConfig } from './worker-protocol';

export interface CanonicalScenario {
  id: string;
  label: string;
  desc: string;
  category: 'governance' | 'attack' | 'twin' | 'economics';
  patch: Partial<BrowserSimConfig>;
}

/**
 * Single canonical catalog of interactive governance scenarios shared by
 * ScenarioBuilder, ScenarioPresetWizard, ControlPanel, and First-Run Mission Strip.
 */
export const SCENARIO_CATALOG: readonly CanonicalScenario[] = [
  {
    id: 'whale-capture',
    label: 'Whale Capture Crisis',
    desc: '6 governance whales vs. quadratic + 15% power cap defense',
    category: 'governance',
    patch: {
      daoId: 'generic',
      governanceRule: 'quadratic',
      numGovernanceWhales: 6,
      votePowerCapFraction: 0.15,
      governanceQuorumPercentage: 0.15,
      seed: 101,
    },
  },
  {
    id: 'futarchy-lab',
    label: 'Futarchy Lab (LMSR)',
    desc: 'Prediction market YES/NO prices decide proposals',
    category: 'governance',
    patch: {
      daoId: 'generic',
      votingMechanism: 'futarchy',
      governanceRule: 'futarchy',
      forumEnabled: true,
      seed: 202,
    },
  },
  {
    id: 'liquid-apathy',
    label: 'Apathy + Liquid Rescue',
    desc: 'High passive base with 3-hop decaying delegation',
    category: 'governance',
    patch: {
      daoId: 'generic',
      governanceRule: 'majority',
      numPassiveMembers: 24,
      numDelegators: 10,
      delegationMaxDepth: 3,
      delegationDecayPerHop: 0.15,
      seed: 303,
    },
  },
  {
    id: 'black-swan-crunch',
    label: 'Black Swan Crunch',
    desc: 'Scheduled market crash + exploit shock test',
    category: 'economics',
    patch: {
      daoId: 'aave',
      useRealGovernance: true,
      blackSwanEnabled: true,
      scheduledBlackSwans: [
        { step: 60, category: 'market_crash', severity: 0.7 },
        { step: 140, category: 'exploit', severity: 0.8 },
      ],
      seed: 404,
    },
  },
  {
    id: 'governance-attack-drill',
    label: 'Flash-Loan & Sybil Attack',
    desc: 'Injects Sybil + Flash-Loan attackers against quadratic defense',
    category: 'attack',
    patch: {
      daoId: 'generic',
      governanceRule: 'quadratic',
      numSybilAttackers: 2,
      numFlashLoanAttackers: 1,
      governanceQuorumPercentage: 0.15,
      seed: 606,
    },
  },
  {
    id: 'optimism-twin',
    label: 'Optimism Bicameral',
    desc: 'Real digital twin governance + adaptive RL agents',
    category: 'twin',
    patch: {
      daoId: 'optimism',
      useRealGovernance: true,
      learningEnabled: true,
      forumEnabled: true,
      seed: 505,
    },
  },
];

export function getScenarioById(id: string): CanonicalScenario | undefined {
  return SCENARIO_CATALOG.find(s => s.id === id);
}

/**
 * Merge a canonical scenario patch into the current BrowserSimConfig
 * and optionally prepare a matched-seed Majority baseline config.
 */
export function mergeScenarioPreset(
  baseConfig: BrowserSimConfig,
  patch: Partial<BrowserSimConfig>
): { primary: BrowserSimConfig; baseline: BrowserSimConfig } {
  const primary: BrowserSimConfig = { ...baseConfig, ...patch };
  const baseline: BrowserSimConfig = {
    ...baseConfig,
    daoId: patch.daoId ?? baseConfig.daoId,
    seed: patch.seed ?? baseConfig.seed ?? 42,
    governanceRule: 'majority',
  };
  return { primary, baseline };
}
