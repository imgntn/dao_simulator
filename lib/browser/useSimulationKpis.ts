'use client';

import { useMemo } from 'react';
import { useActiveSnapshot } from './useActiveSnapshot';
import { useSimulationStore } from './simulation-store';
import type { SimulationEvent } from './worker-protocol';

export interface SimulationKpis {
  step: number;
  memberCount: number;
  treasuryFunds: number;
  tokenPrice: number;
  gini: number;
  avgParticipationRate: number;
  openProposalCount: number;
  proposalsApproved: number;
  proposalsRejected: number;
  participationDelta: number;
  inequalityDelta: number;
  treasuryDelta: number;
  signal: string;
  latestEvent: SimulationEvent | undefined;
}

/**
 * Shared memoized KPI selector hook used by SimulationCommandBar,
 * OutcomeSummary, and MetricsDashboard to avoid redundant derivation.
 */
export function useSimulationKpis(): SimulationKpis | null {
  const snapshot = useActiveSnapshot();
  const previous = useSimulationStore(s => s.previousSnapshot);

  return useMemo(() => {
    if (!snapshot) return null;
    const baseline = previous ?? snapshot;
    const participationDelta = snapshot.avgParticipationRate - baseline.avgParticipationRate;
    const inequalityDelta = snapshot.gini - baseline.gini;
    const treasuryDelta = snapshot.treasuryFunds - baseline.treasuryFunds;
    const latestEvent = snapshot.recentEvents[0];

    const signal =
      participationDelta >= 0.01
        ? 'Participation is strengthening.'
        : participationDelta <= -0.01
          ? 'Participation is weakening.'
          : inequalityDelta >= 0.015
            ? 'Power is concentrating.'
            : inequalityDelta <= -0.015
              ? 'Power is spreading more evenly.'
              : 'The latest state is broadly stable.';

    return {
      step: snapshot.step,
      memberCount: snapshot.memberCount,
      treasuryFunds: snapshot.treasuryFunds,
      tokenPrice: snapshot.tokenPrice,
      gini: snapshot.gini,
      avgParticipationRate: snapshot.avgParticipationRate,
      openProposalCount: snapshot.openProposalCount,
      proposalsApproved: snapshot.proposalsApproved,
      proposalsRejected: snapshot.proposalsRejected,
      participationDelta,
      inequalityDelta,
      treasuryDelta,
      signal,
      latestEvent,
    };
  }, [previous, snapshot]);
}
