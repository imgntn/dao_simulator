// Proposal data structures

import type { DAO } from './dao';
import type { Project } from './project';
import { DelegationResolver } from '../delegation/delegation-resolver';

const PROPOSAL_STATUSES = new Set<Proposal['status']>([
  'open',
  'approved',
  'rejected',
  'completed',
  'expired',
]);

function nonNegativeFinite(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
}

function positiveFinite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function validProposalStatus(value: unknown): Proposal['status'] {
  return typeof value === 'string' && PROPOSAL_STATUSES.has(value as Proposal['status'])
    ? value as Proposal['status']
    : 'open';
}

export class Proposal {
  dao: DAO;
  creator: string;  // Creator's unique ID
  title: string;
  description: string;
  fundingGoal: number;
  duration: number;
  project: Project | null;
  status: 'open' | 'approved' | 'rejected' | 'completed' | 'expired' = 'open';
  votes: Map<string, { vote: boolean | 'abstain'; weight: number }> = new Map();
  votesFor: number = 0;
  votesAgainst: number = 0;
  votesAbstain: number = 0;
  comments: Array<{ member: string; sentiment: string }> = [];
  delegatedSupport: Map<string, number> = new Map();
  topic: string;
  creationTime: number = 0;
  lastActivityStep: number = 0;
  resolvedTime?: number;  // Timestamp when proposal was resolved (approved/rejected/expired)
  votingPeriod: number;
  currentFunding: number = 0;
  uniqueId: string;
  type: string = 'default';
  isMalicious: boolean = false;
  bondAmount: number = 0;
  bondRefunded: boolean = false;
  bondSlashed: boolean = false;
  quorumMet?: boolean;

  // Ranked choice voting: maps memberId → ordered list of option IDs (most to least preferred)
  ballots: Map<string, string[]> = new Map();
  // Option labels for ranked choice proposals (e.g. ['Option A', 'Option B', 'Option C'])
  options: string[] = [];

  // Voting power snapshot - captures member balances at proposal creation
  // This prevents flash loan attacks and ensures votes are counted against
  // the balance at proposal creation, not current balance
  votingPowerSnapshot: Map<string, number> = new Map();
  totalSupplySnapshot: number = 0;
  quorumThresholdSnapshot: number = 0;
  approvalThresholdSnapshot: number = 0.5;
  governanceRuleSnapshot: string = 'majority';
  snapshotTaken: boolean = false;

  // Track members who have had their delegation revoked for this proposal
  // When someone votes directly, their delegated power should not count twice
  private delegationRevokedFor: Set<string> = new Set();

  constructor(
    dao: DAO,
    creator: string,
    title: string,
    description: string,
    fundingGoal: number,
    duration: number,
    topic: string = 'Default Topic',
    project: Project | null = null
  ) {
    this.dao = dao;
    this.creator = creator;
    this.title = title;
    this.description = description;
    this.fundingGoal = nonNegativeFinite(fundingGoal);
    this.duration = nonNegativeFinite(duration);
    this.project = project;
    this.topic = topic;
    this.votingPeriod = this.duration;
    this.uniqueId = '';  // Will be set by DAO when added
  }

  /**
   * Record activity on the proposal for inactivity tracking
   */
  recordActivity(step: number): void {
    this.lastActivityStep = step;
  }

  /**
   * Take a snapshot of voting power for all DAO members
   * This should be called when the proposal is created to lock in voting power
   * and prevent flash loan attacks.
   *
   * Voting power includes:
   * - Member's own tokens
   * - Member's staked tokens
   * - Transitive delegated power from all delegators
   */
  takeVotingPowerSnapshot(): void {
    if (this.snapshotTaken) {
      return; // Snapshot already taken
    }

    let totalSupply = 0;
    for (const member of this.dao.members) {
      // Voting power = own tokens + staked + all delegated power (transitive)
      const votingPower = nonNegativeFinite(DelegationResolver.resolveVotingPower(member));
      this.votingPowerSnapshot.set(member.uniqueId, votingPower);
      // Track total token supply (tokens + staked + delegated-out) for quorum denominator
      let delegatedOut = 0;
      for (const [, amount] of member.delegations) {
        delegatedOut += nonNegativeFinite(amount);
      }
      totalSupply += nonNegativeFinite(member.tokens) + nonNegativeFinite(member.stakedTokens) + delegatedOut;
    }
    this.totalSupplySnapshot = totalSupply;
    this.quorumThresholdSnapshot = nonNegativeFinite(this.dao.governanceQuorumPercentage);
    this.approvalThresholdSnapshot = nonNegativeFinite(this.dao.governanceApprovalThreshold);
    this.governanceRuleSnapshot = this.dao.governanceRuleName;
    this.snapshotTaken = true;
  }

  /**
   * Get the snapshotted voting power for a member
   * Returns 0 if member wasn't in the DAO at snapshot time
   */
  getSnapshotVotingPower(memberId: string): number {
    return this.votingPowerSnapshot.get(memberId) || 0;
  }

  /**
   * Revoke delegation for a specific member on this proposal
   * Called when someone votes directly - their delegated power should not count twice
   * This prevents double-voting through delegation
   */
  revokeDelegationFor(
    delegatorId: string,
    delegateId: string,
    amount: number,
    deductFromDelegateVote: boolean = false
  ): void {
    const safeAmount = positiveFinite(amount);
    if (safeAmount === null) {
      return;
    }

    // Remove delegated support if it was already counted via delegate
    const existingSupport = this.delegatedSupport.get(delegatorId);
    if (existingSupport !== undefined && existingSupport >= safeAmount) {
      this.delegatedSupport.set(delegatorId, existingSupport - safeAmount);
    }

    // Only when the delegator votes directly after their delegate already voted,
    // deduct the delegator's delegated weight from the delegate's tally so tokens
    // are never double-counted.
    if (deductFromDelegateVote) {
      const delegateVote = this.votes.get(delegateId);
      if (delegateVote && !this.delegationRevokedFor.has(delegatorId)) {
        const deduct = Math.min(safeAmount, delegateVote.weight);
        if (deduct > 0) {
          delegateVote.weight = Math.max(0, delegateVote.weight - deduct);
          if (delegateVote.vote === 'abstain') {
            this.votesAbstain = Math.max(0, this.votesAbstain - deduct);
          } else if (delegateVote.vote === true) {
            this.votesFor = Math.max(0, this.votesFor - deduct);
          } else {
            this.votesAgainst = Math.max(0, this.votesAgainst - deduct);
          }
        }
      }
    }

    this.delegationRevokedFor.add(delegatorId);

    if (this.dao.eventBus) {
      this.dao.eventBus.publish('delegation_revoked_on_vote', {
        step: this.dao.currentStep,
        proposal: this.title,
        delegator: delegatorId,
        delegate: delegateId,
        amount: safeAmount,
      });
    }
  }

  /**
   * Check if a member's delegation has been revoked for this proposal
   */
  isDelegationRevokedFor(memberId: string): boolean {
    return this.delegationRevokedFor.has(memberId);
  }

  addVote(memberId: string, vote: boolean | 'abstain', weight: number = 1): boolean {
    // Reject votes on closed proposals
    if (this.status !== 'open') {
      return false;
    }

    const providedWeight = positiveFinite(weight);
    if (providedWeight === null) {
      return false;
    }

    if (vote !== true && vote !== false && vote !== 'abstain') {
      return false;
    }

    if (!this.votes.has(memberId)) {
      // Use snapshot voting power if available (prevents flash loan attacks)
      // If no snapshot, fall back to provided weight for backwards compatibility
      let effectiveWeight = providedWeight;
      if (this.snapshotTaken && this.dao?.snapshotProtectionEnabled !== false) {
        const snapshotPower = this.votingPowerSnapshot.get(memberId);
        if (snapshotPower !== undefined) {
          // Member had no power at snapshot time — reject vote
          if (!Number.isFinite(snapshotPower) || snapshotPower <= 0) return false;
          // Use the MINIMUM of snapshot power and provided weight
          // This ensures votes can't exceed what member had at proposal creation
          effectiveWeight = Math.min(snapshotPower, providedWeight);
        } else {
          // Member wasn't in DAO at snapshot time - no voting rights
          if (this.dao.eventBus) {
            this.dao.eventBus.publish('vote_rejected_no_snapshot', {
              step: this.dao.currentStep,
              proposal: this.title,
              member: memberId,
              reason: 'Member joined after proposal creation snapshot',
            });
          }
          return false;
        }
      }

      if (!Number.isFinite(effectiveWeight) || effectiveWeight <= 0) {
        return false;
      }

      this.votes.set(memberId, { vote, weight: effectiveWeight });

      if (vote === 'abstain') {
        this.votesAbstain += effectiveWeight;
      } else if (vote) {
        this.votesFor += effectiveWeight;
      } else {
        this.votesAgainst += effectiveWeight;
      }

      // CRITICAL FIX: Auto-revoke any delegations this member made
      // When voting directly, delegated power should not also count via delegate
      // This prevents double-voting through delegation
      const member = this.dao?.members?.find(m => m.uniqueId === memberId);
      if (member && !this.isDelegationRevokedFor(memberId)) {
        for (const [delegateId, amount] of member.delegations.entries()) {
          if (amount > 0) {
            this.revokeDelegationFor(memberId, delegateId, amount, true);
          }
        }
      }

      if (this.dao.eventBus) {
        this.dao.eventBus.publish('vote_cast', {
          step: this.dao.currentStep,
          proposal: this.title,
          member: memberId,
          vote,
          weight: effectiveWeight,
        });
      }
      this.recordActivity(this.dao.currentStep);
      return true;
    }
    return false;  // Already voted
  }

  /**
   * Reset voting-related data (used between multi-stage voting phases)
   */
  resetVotingData(): void {
    this.votes.clear();
    this.votesFor = 0;
    this.votesAgainst = 0;
    this.votesAbstain = 0;
    this.delegatedSupport.clear();
    this.delegationRevokedFor.clear();
  }

  addComment(memberId: string, sentiment: string): void {
    this.comments.push({ member: memberId, sentiment });

    if (this.dao.eventBus) {
      this.dao.eventBus.publish('comment_added', {
        step: this.dao.currentStep,
        proposal: this.title,
        member: memberId,
        sentiment,
      });
    }
    this.recordActivity(this.dao.currentStep);
  }

  receiveDelegatedSupport(delegatorId: string, tokenAmount: number): void {
    const safeAmount = positiveFinite(tokenAmount);
    if (safeAmount === null) {
      return;
    }

    const current = this.delegatedSupport.get(delegatorId) || 0;
    this.delegatedSupport.set(delegatorId, current + safeAmount);
    this.recordActivity(this.dao.currentStep);
  }

  receiveInvestment(investorId: string, amount: number): void {
    const safeAmount = positiveFinite(amount);
    if (safeAmount === null) {
      return;
    }

    this.currentFunding += safeAmount;
    this.recordActivity(this.dao.currentStep);
  }

  get closed(): boolean {
    return this.status !== 'open';
  }

  toDict(): any {
    return {
      uniqueId: this.uniqueId,
      title: this.title,
      description: this.description,
      fundingGoal: this.fundingGoal,
      duration: this.duration,
      topic: this.topic,
      status: this.status,
      votesFor: this.votesFor,
      votesAgainst: this.votesAgainst,
      votesAbstain: this.votesAbstain,
      currentFunding: this.currentFunding,
      creator: this.creator,
      creationTime: this.creationTime,
      lastActivityStep: this.lastActivityStep,
      resolvedTime: this.resolvedTime,
      votingPeriod: this.votingPeriod,
      type: this.type,
      isMalicious: this.isMalicious,
      bondAmount: this.bondAmount,
      bondRefunded: this.bondRefunded,
      bondSlashed: this.bondSlashed,
      quorumMet: this.quorumMet,
      // Serialize voting power snapshot for checkpoint restore
      votingPowerSnapshot: Object.fromEntries(this.votingPowerSnapshot),
      totalSupplySnapshot: this.totalSupplySnapshot,
      quorumThresholdSnapshot: this.quorumThresholdSnapshot,
      approvalThresholdSnapshot: this.approvalThresholdSnapshot,
      governanceRuleSnapshot: this.governanceRuleSnapshot,
      snapshotTaken: this.snapshotTaken,
    };
  }

  static fromDict(data: any, dao: DAO): Proposal {
    const proposal = new Proposal(
      dao,
      data.creator || '',
      data.title || '',
      data.description || '',
      data.fundingGoal || 0,
      data.duration || 0,
      data.topic || 'Default Topic',
      null
    );

    proposal.status = validProposalStatus(data.status);
    proposal.votesFor = nonNegativeFinite(data.votesFor);
    proposal.votesAgainst = nonNegativeFinite(data.votesAgainst);
    proposal.votesAbstain = nonNegativeFinite(data.votesAbstain);
    proposal.currentFunding = nonNegativeFinite(data.currentFunding);
    proposal.creationTime = nonNegativeFinite(data.creationTime);
    proposal.lastActivityStep = nonNegativeFinite(data.lastActivityStep) || proposal.creationTime;
    proposal.resolvedTime = data.resolvedTime === undefined ? undefined : nonNegativeFinite(data.resolvedTime);
    proposal.votingPeriod = nonNegativeFinite(data.votingPeriod) || proposal.duration;
    proposal.uniqueId = data.uniqueId || '';
    proposal.type = data.type || 'default';
    proposal.isMalicious = data.isMalicious || false;
    proposal.bondAmount = nonNegativeFinite(data.bondAmount);
    proposal.bondRefunded = data.bondRefunded || false;
    proposal.bondSlashed = data.bondSlashed || false;
    proposal.quorumMet = data.quorumMet;

    // Restore voting power snapshot
    if (data.votingPowerSnapshot) {
      proposal.votingPowerSnapshot = new Map(
        Object.entries(data.votingPowerSnapshot).map(([memberId, votingPower]) => [
          memberId,
          nonNegativeFinite(votingPower),
        ])
      );
    }
    proposal.totalSupplySnapshot = nonNegativeFinite(data.totalSupplySnapshot);
    proposal.quorumThresholdSnapshot = nonNegativeFinite(data.quorumThresholdSnapshot);
    proposal.approvalThresholdSnapshot = nonNegativeFinite(data.approvalThresholdSnapshot) || 0.5;
    proposal.governanceRuleSnapshot = typeof data.governanceRuleSnapshot === 'string'
      ? data.governanceRuleSnapshot
      : dao.governanceRuleName;
    proposal.snapshotTaken = data.snapshotTaken || false;

    return proposal;
  }
}

export class FundingProposal extends Proposal {
  constructor(
    dao: DAO,
    creator: string,
    title: string,
    description: string,
    fundingGoal: number,
    duration: number,
    project: Project
  ) {
    super(dao, creator, title, description, fundingGoal, duration, 'Funding', project);
    this.type = 'funding';
  }
}

export class GovernanceProposal extends Proposal {
  setting: string;
  value: any;

  constructor(
    dao: DAO,
    creator: string,
    title: string,
    description: string,
    setting: string,
    value: any,
    duration: number
  ) {
    super(dao, creator, title, description, 0, duration, 'Governance', null);
    this.setting = setting;
    this.value = value;
    this.type = 'governance';
  }
}

export class MembershipProposal extends Proposal {
  newMember: string;

  constructor(
    dao: DAO,
    creator: string,
    title: string,
    description: string,
    newMember: string,
    duration: number
  ) {
    super(dao, creator, title, description, 0, duration, 'Membership', null);
    this.newMember = newMember;
    this.type = 'membership';
  }
}

export class BountyProposal extends Proposal {
  bountyAmount: number;
  requiredSkills: string[];
  completed: boolean = false;

  constructor(
    dao: DAO,
    creator: string,
    title: string,
    description: string,
    bountyAmount: number,
    requiredSkills: string[],
    duration: number
  ) {
    super(dao, creator, title, description, bountyAmount, duration, 'Bounty', null);
    this.bountyAmount = bountyAmount;
    this.requiredSkills = requiredSkills;
    this.type = 'bounty';
  }
}

// =============================================================================
// MULTI-STAGE TYPE GUARD
// =============================================================================

/** Structural interface for proposals with multi-stage pipeline support */
export interface MultiStageFields {
  stageConfigs: unknown[];
  currentStageIndex: number;
  currentStageState?: { startStep: number; endStep: number };
  isInVotingStage: boolean;
}

/** Type guard: returns true if a proposal has multi-stage pipeline fields */
export function isMultiStageProposal(p: Proposal): p is Proposal & MultiStageFields {
  return Array.isArray((p as Proposal & Partial<MultiStageFields>).stageConfigs);
}
