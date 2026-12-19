/**
 * Proposal Disbursement & Bond Settlement
 *
 * Extracted from DAOSimulation for clean separation of treasury settlement
 * and governance proposal lifecycle.
 */

import type { DAO } from '../data-structures/dao';
import type { Proposal } from '../data-structures/proposal';
import type { EventBus } from '../utils/event-bus';

export function disburseApprovedProposal(
  dao: DAO,
  eventBus: EventBus,
  currentStep: number,
  proposal: Proposal
): number {
  if (proposal.fundingGoal <= 0) return 0;
  const token = dao.getPrimaryTokenSymbol();
  const available = dao.treasury.getTokenBalance(token);
  if (available <= 0) return 0;

  const creator = dao.members.find(m => m.uniqueId === proposal.creator);
  if (!creator) return 0;

  const maxSpendFrac = dao.treasuryPolicy.enabled
    ? Math.max(0.01, Math.min(1, dao.treasuryPolicy.maxSpendFraction))
    : 0.25;
  const maxDisbursable = available * maxSpendFrac;
  const remainingGoal = Math.max(0, proposal.fundingGoal - proposal.currentFunding);
  const targetDisbursement = Math.min(remainingGoal, maxDisbursable);
  if (targetDisbursement <= 0) return 0;

  const disbursed = dao.treasury.withdraw(token, targetDisbursement, currentStep, {
    source: 'treasury:liquid',
    destination: `member:${creator.uniqueId}`,
    event: 'proposal_funding_disbursement',
  });
  if (disbursed > 0) {
    creator.tokens += disbursed;
    proposal.currentFunding += disbursed;
    if (proposal.project) {
      proposal.project.currentFunding += disbursed;
    }
    eventBus.publish('treasury_change', {
      step: currentStep,
      amount: -disbursed,
      reason: `proposal_approved:${proposal.uniqueId}`,
      newBalance: dao.treasury.funds,
    });
  }
  return disbursed;
}

export function settleProposalBond(
  dao: DAO,
  eventBus: EventBus,
  currentStep: number,
  proposal: Proposal,
  refundEligible: boolean,
  reason: string
): void {
  if (proposal.bondAmount <= 0 || proposal.bondRefunded || proposal.bondSlashed) {
    return;
  }

  const creator = dao.members.find(m => m.uniqueId === proposal.creator);
  if (refundEligible && proposal.quorumMet && creator) {
    const token = dao.getPrimaryTokenSymbol();
    const refundable = Math.min(
      proposal.bondAmount,
      dao.treasury.getTokenBalance(token)
    );
    if (refundable > 0) {
      dao.treasury.withdraw(token, refundable, currentStep);
      creator.tokens += refundable;
    }
    proposal.bondRefunded = true;
    eventBus.publish('proposal_bond_refunded', {
      step: currentStep,
      proposalId: proposal.uniqueId,
      creator: proposal.creator,
      amount: refundable,
      reason,
    });
    return;
  }

  proposal.bondSlashed = true;
  eventBus.publish('proposal_bond_slashed', {
    step: currentStep,
    proposalId: proposal.uniqueId,
    creator: proposal.creator,
    amount: proposal.bondAmount,
    reason,
  });
}
