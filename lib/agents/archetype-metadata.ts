/**
 * Canonical Agent Archetype Display Metadata
 *
 * Single source of truth for human-readable archetype display names and short
 * badges shared by visual-layout-worker, Sanctum UI, and analytics views.
 */

export interface ArchetypeDisplayMeta {
  readonly name: string;
  readonly short: string;
}

export const ARCHETYPE_DISPLAY_META: Readonly<Record<string, ArchetypeDisplayMeta>> = Object.freeze({
  developer: { name: 'Developer', short: 'DEV' },
  investor: { name: 'Investor', short: 'INV' },
  trader: { name: 'Trader', short: 'TRD' },
  delegator: { name: 'Delegator', short: 'DEL' },
  proposalcreator: { name: 'Proposal Creator', short: 'PROP' },
  validator: { name: 'Validator', short: 'VAL' },
  passive: { name: 'Passive Member', short: 'PASS' },
  governanceexpert: { name: 'Governance Expert', short: 'GOV' },
  whale: { name: 'Governance Whale', short: 'WHALE' },
  riskmanager: { name: 'Risk Manager', short: 'RISK' },
  speculator: { name: 'Speculator', short: 'SPEC' },
  staker: { name: 'Staker', short: 'STK' },
  sybilattacker: { name: 'Sybil Attacker', short: 'SYB' },
  flashloanattacker: { name: 'Flash-Loan Attacker', short: 'FLSH' },
  auditor: { name: 'Auditor', short: 'AUD' },
  regulator: { name: 'Regulator', short: 'REG' },
  marketmaker: { name: 'Market Maker', short: 'MM' },
  whistleblower: { name: 'Whistleblower', short: 'WBL' },
  arbitrator: { name: 'Arbitrator', short: 'ARB' },
});
