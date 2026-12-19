/**
 * Canonical Agent Registry
 *
 * Single source of truth for resolving agent constructor classes by normalized
 * type key (used by simulation-worker, custom agent injection, and CLI tools).
 */

import * as agentsMod from './index';
import type { DAOMember } from './base';

export type AgentConstructor = new (
  uniqueId: string,
  model: unknown,
  tokens: number,
  reputation: number,
  location: string
) => DAOMember;

export const AGENT_CLASS_MAP: Readonly<Record<string, AgentConstructor>> = Object.freeze({
  developer: agentsMod.Developer as unknown as AgentConstructor,
  investor: agentsMod.Investor as unknown as AgentConstructor,
  trader: agentsMod.Trader as unknown as AgentConstructor,
  adaptiveinvestor: agentsMod.AdaptiveInvestor as unknown as AgentConstructor,
  delegator: agentsMod.Delegator as unknown as AgentConstructor,
  liquiddelegator: agentsMod.LiquidDelegator as unknown as AgentConstructor,
  proposalcreator: agentsMod.ProposalCreator as unknown as AgentConstructor,
  validator: agentsMod.Validator as unknown as AgentConstructor,
  passivemember: agentsMod.PassiveMember as unknown as AgentConstructor,
  governanceexpert: agentsMod.GovernanceExpert as unknown as AgentConstructor,
  governancewhale: agentsMod.GovernanceWhale as unknown as AgentConstructor,
  riskmanager: agentsMod.RiskManager as unknown as AgentConstructor,
  speculator: agentsMod.Speculator as unknown as AgentConstructor,
  marketmaker: agentsMod.MarketMaker as unknown as AgentConstructor,
  whistleblower: agentsMod.Whistleblower as unknown as AgentConstructor,
  auditor: agentsMod.Auditor as unknown as AgentConstructor,
  arbitrator: agentsMod.Arbitrator as unknown as AgentConstructor,
  regulator: agentsMod.Regulator as unknown as AgentConstructor,
  stakeragent: agentsMod.StakerAgent as unknown as AgentConstructor,
  citizenagent: agentsMod.CitizenAgent as unknown as AgentConstructor,
  stewardagent: agentsMod.StewardAgent as unknown as AgentConstructor,
  securitycouncilmember: agentsMod.SecurityCouncilMember as unknown as AgentConstructor,
  sybilattacker: agentsMod.SybilAttacker as unknown as AgentConstructor,
  flashloanattacker: agentsMod.FlashLoanAttacker as unknown as AgentConstructor,
  rltrader: agentsMod.RLTrader as unknown as AgentConstructor,
  serviceprovider: agentsMod.ServiceProvider as unknown as AgentConstructor,
  bountyhunter: agentsMod.BountyHunter as unknown as AgentConstructor,
  externalpartner: agentsMod.ExternalPartner as unknown as AgentConstructor,
  artist: agentsMod.Artist as unknown as AgentConstructor,
  collector: agentsMod.Collector as unknown as AgentConstructor,
});

export function normalizeAgentTypeKey(typeName: string): string {
  return typeName.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function resolveAgentClass(typeName: string): AgentConstructor {
  const key = normalizeAgentTypeKey(typeName);
  return AGENT_CLASS_MAP[key] ?? (agentsMod.DAOMember as unknown as AgentConstructor);
}
