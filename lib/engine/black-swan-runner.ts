/**
 * Black Swan Runner
 *
 * Extracted from DAOSimulation to isolate exogenous shock firing, decay
 * aggregation, treasury drain, and member-exit dynamics.
 */

import type { DAO } from '../data-structures/dao';
import type { EventBus } from '../utils/event-bus';
import type { ForumState } from '../data-structures/forum';
import type { BlackSwanEvent } from '../data-structures/black-swan';
import type { Scheduler } from '@/types/simulation';
import { random } from '../utils/random';
import { logger } from '../utils/logger';

export interface BlackSwanRunnerContext {
  currentStep: number;
  dao: DAO;
  eventBus: EventBus;
  schedule: Scheduler;
  forumState: ForumState | null;
  blackSwanSchedule: BlackSwanEvent[];
  activeBlackSwans: BlackSwanEvent[];
  triggerMarketShock: (severity: number) => void;
}

export interface BlackSwanStepResult {
  firedDelta: number;
  currentBeliefShift: number;
  currentParticipationDrop: number;
  activeBlackSwans: BlackSwanEvent[];
}

export function applyBlackSwanImmediate(
  ctx: BlackSwanRunnerContext,
  event: BlackSwanEvent
): void {
  const effects = event.effects;

  if (effects.priceShock) {
    ctx.triggerMarketShock(effects.priceShock);
  }

  if (effects.treasuryDrain && effects.treasuryDrain > 0) {
    const funds = ctx.dao.treasury.funds;
    const drainAmount = funds * effects.treasuryDrain;
    if (drainAmount > 0) {
      ctx.dao.treasury.withdraw(
        ctx.dao.tokenSymbol,
        drainAmount,
        ctx.currentStep,
        {
          source: 'treasury:liquid',
          destination: 'external:black_swan_loss',
          event: 'black_swan_treasury_drain',
        }
      );
      ctx.eventBus.publish('treasury_change', {
        step: ctx.currentStep,
        amount: -drainAmount,
        reason: 'black_swan_drain',
        newBalance: ctx.dao.treasury.funds,
      });
    }
  }

  if (effects.fatigueSpike && effects.fatigueSpike > 0) {
    for (const member of ctx.dao.members) {
      member.voterFatigue = Math.min(1, member.voterFatigue + effects.fatigueSpike);
    }
  }

  if (effects.optimismDamage && effects.optimismDamage > 0) {
    for (const member of ctx.dao.members) {
      member.optimism = Math.max(0, member.optimism - effects.optimismDamage);
    }
  }

  if (effects.forumSentimentShock && ctx.forumState) {
    const topic = ctx.forumState.createTopic('system', 'governance', ctx.currentStep);
    ctx.forumState.addPost(topic.id, 'system', effects.forumSentimentShock, ctx.currentStep, 'oppose');
  }

  if (effects.memberExitFraction && effects.memberExitFraction > 0) {
    const exitCount = Math.floor(ctx.dao.members.length * effects.memberExitFraction);
    if (exitCount > 0) {
      const candidates = [...ctx.dao.members];
      for (let i = candidates.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
      }
      const toRemove = candidates.slice(0, Math.min(exitCount, candidates.length - 1));
      for (const member of toRemove) {
        ctx.dao.settlePermanentMemberExit(member, 'black_swan_member_exit');
        ctx.dao.removeMember(member);
        ctx.schedule.remove(member);
        ctx.eventBus.publish('member_left', {
          step: ctx.currentStep,
          memberId: member.uniqueId,
          reason: 'black_swan_exit',
        });
      }
    }
  }
}

export function processBlackSwanStep(ctx: BlackSwanRunnerContext): BlackSwanStepResult {
  const step = ctx.currentStep;
  const active = [...ctx.activeBlackSwans];
  let firedDelta = 0;

  for (const event of ctx.blackSwanSchedule) {
    if (event.step === step) {
      active.push(event);
      firedDelta++;
      applyBlackSwanImmediate(ctx, event);

      ctx.eventBus.publish('black_swan', {
        step,
        event: event.id,
        category: event.category,
        name: event.name,
        severity: event.severity,
        duration: event.duration,
        effects: event.effects,
      });

      logger.info(
        `Black swan event: ${event.name} (${event.category}) severity=${event.severity.toFixed(2)} at step ${step}`
      );
    }
  }

  let totalBeliefShift = 0;
  let totalParticipationDrop = 0;
  for (const event of active) {
    const elapsed = step - event.step;
    const decay = Math.max(0, 1 - elapsed / event.duration);
    if (event.effects.beliefShift) {
      totalBeliefShift += event.effects.beliefShift * decay;
    }
    if (event.effects.participationDrop) {
      totalParticipationDrop += event.effects.participationDrop * decay;
    }
  }

  return {
    firedDelta,
    currentBeliefShift: totalBeliefShift,
    currentParticipationDrop: Math.min(1, totalParticipationDrop),
    activeBlackSwans: active.filter(e => step - e.step < e.duration),
  };
}
