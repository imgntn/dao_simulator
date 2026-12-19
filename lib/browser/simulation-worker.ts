/**
 * Simulation Worker
 *
 * Web Worker entry point that runs the DAOSimulation engine off the main thread.
 * Communicates via postMessage with structured clone.
 */

/// <reference lib="webworker" />

import { DAOSimulation } from '../engine/simulation';
import { Proposal } from '../data-structures/proposal';
import type { DAOMember } from '../agents/base';
import { browserConfigToSimConfig } from '../config/config-mapper';
import { CalibrationLoader } from '../digital-twins/calibration-loader';
import type { CalibrationProfile } from '../digital-twins/calibration-loader';
import { BrowserCalibrationProvider } from './browser-calibration-provider';
import { extractSnapshot, clearTokenHistories } from './snapshot-extractor';
import type {
  WorkerInMessage,
  WorkerOutMessage,
  BrowserSimConfig,
  SimulationEvent,
  CustomAgentProfile,
} from './worker-protocol';

const ctx = self as unknown as DedicatedWorkerGlobalScope;

let sim: DAOSimulation | null = null;
let currentConfig: BrowserSimConfig | null = null;
let intervalId: ReturnType<typeof setInterval> | null = null;
let stepsPerSecond = 10;
let stepInFlight = false;
let simulationGeneration = 0;
let recentEvents: SimulationEvent[] = [];
let eventBuffer: SimulationEvent[] = [];
const MAX_RECENT_EVENTS = 30;

/** Convert BrowserSimConfig to DAOSimulationConfig */
function toSimConfig(config: BrowserSimConfig, _profile: CalibrationProfile | null) {
  return browserConfigToSimConfig(config);
}

/** Instantiate and register a real agent subclass matching profile.type */
async function createAndRegisterAgent(simulation: DAOSimulation, profile: CustomAgentProfile): Promise<void> {
  const existingMember = simulation.dao.members[0];
  if (!existingMember) return;
  const model = (existingMember as unknown as { model?: unknown }).model;
  if (!model) return;

  const agentsMod = await import('../agents');
  const typeKey = profile.type.toLowerCase().replace(/[^a-z0-9]/g, '');

  type AgentCtorType = new (uniqueId: string, model: unknown, tokens: number, reputation: number, location: string) => DAOMember;
  const classMap: Record<string, AgentCtorType> = {
    developer: agentsMod.Developer as unknown as AgentCtorType,
    investor: agentsMod.Investor as unknown as AgentCtorType,
    trader: agentsMod.Trader as unknown as AgentCtorType,
    delegator: agentsMod.Delegator as unknown as AgentCtorType,
    liquiddelegator: agentsMod.LiquidDelegator as unknown as AgentCtorType,
    proposalcreator: agentsMod.ProposalCreator as unknown as AgentCtorType,
    validator: agentsMod.Validator as unknown as AgentCtorType,
    passivemember: agentsMod.PassiveMember as unknown as AgentCtorType,
    governanceexpert: agentsMod.GovernanceExpert as unknown as AgentCtorType,
    governancewhale: agentsMod.GovernanceWhale as unknown as AgentCtorType,
    riskmanager: agentsMod.RiskManager as unknown as AgentCtorType,
    speculator: agentsMod.Speculator as unknown as AgentCtorType,
    marketmaker: agentsMod.MarketMaker as unknown as AgentCtorType,
    whistleblower: agentsMod.Whistleblower as unknown as AgentCtorType,
    auditor: agentsMod.Auditor as unknown as AgentCtorType,
    arbitrator: agentsMod.Arbitrator as unknown as AgentCtorType,
    regulator: agentsMod.Regulator as unknown as AgentCtorType,
    stakeragent: agentsMod.StakerAgent as unknown as AgentCtorType,
    citizenagent: agentsMod.CitizenAgent as unknown as AgentCtorType,
    stewardagent: agentsMod.StewardAgent as unknown as AgentCtorType,
    securitycouncilmember: agentsMod.SecurityCouncilMember as unknown as AgentCtorType,
    sybilattacker: agentsMod.SybilAttacker as unknown as AgentCtorType,
    flashloanattacker: agentsMod.FlashLoanAttacker as unknown as AgentCtorType,
  };

  const AgentCtor = classMap[typeKey] ?? (agentsMod.DAOMember as unknown as AgentCtorType);
  const memberId = profile.name?.trim() || `custom_${profile.type}_${simulation.currentStep}_${simulation.dao.members.length}`;
  const member = new AgentCtor(
    memberId,
    model,
    profile.tokens,
    1.0,
    'sanctum'
  );
  member.daoId = simulation.dao.daoId;

  member.optimism = profile.optimism;
  member.oppositionBias = profile.oppositionBias;

  simulation.dao.members.push(member);
  simulation.schedule.add(member);
  simulation.eventBus.publish('member_joined', {
    step: simulation.currentStep,
    memberId: member.uniqueId,
    type: profile.type,
    custom: true,
  });
}

/** Apply live injectable config changes to an active simulation */
function applyLiveConfigChanges(simulation: DAOSimulation, changes: Partial<BrowserSimConfig>): void {
  if (changes.governanceRule && changes.governanceRule !== '') {
    simulation.setGovernanceRule(changes.governanceRule, {
      quorumPercentage: changes.governanceQuorumPercentage,
    });
  } else if (changes.governanceQuorumPercentage !== undefined) {
    simulation.setQuorumPercentage(changes.governanceQuorumPercentage);
  }
  if (changes.votePowerQuadraticThreshold !== undefined) {
    simulation.dao.votingPowerPolicy.quadraticThreshold = changes.votePowerQuadraticThreshold;
  }
  if (changes.votePowerCapFraction !== undefined) {
    simulation.dao.votingPowerPolicy.capFraction = changes.votePowerCapFraction;
  }
  if (changes.forumEnabled !== undefined) {
    simulation.setForumEnabled(changes.forumEnabled);
  }
  if (changes.blackSwanEnabled !== undefined) {
    simulation.setBlackSwanEnabled(changes.blackSwanEnabled, {
      frequency: changes.blackSwanFrequency,
      severityScale: changes.blackSwanSeverityScale,
    });
  }
  if (changes.snapshotProtectionEnabled !== undefined) {
    simulation.dao.snapshotProtectionEnabled = changes.snapshotProtectionEnabled;
  }
  if (changes.votingActivity !== undefined && Number.isFinite(changes.votingActivity)) {
    simulation.dao.votingActivity = Math.max(0.01, Math.min(1, changes.votingActivity));
  }
  if (changes.priceVolatility !== undefined && Number.isFinite(changes.priceVolatility)) {
    simulation.priceVolatility = Math.max(0, Math.min(0.5, changes.priceVolatility));
  }
  if (changes.tokenEmissionRate !== undefined && Number.isFinite(changes.tokenEmissionRate)) {
    simulation.tokenEmissionRate = Math.max(0, changes.tokenEmissionRate);
  }
}

/** Wire up event bus to capture events for the snapshot */
function wireEvents(simulation: DAOSimulation): void {
  const bus = simulation.eventBus;
  let voteCount = 0;

  bus.subscribe('proposal_created', (data: Record<string, unknown>) => {
    pushEvent('proposal_created', `Proposal created: ${data.title || data.proposalId || 'unknown'}`);
  });

  bus.subscribe('proposal_approved', (data: Record<string, unknown>) => {
    pushEvent('proposal_approved', `Proposal approved: ${data.proposalId || 'unknown'}`);
  });

  bus.subscribe('proposal_rejected', (data: Record<string, unknown>) => {
    pushEvent('proposal_rejected', `Proposal rejected: ${data.proposalId || 'unknown'}`);
  });

  bus.subscribe('proposal_expired', (data: Record<string, unknown>) => {
    pushEvent('proposal_expired', `Proposal expired: ${data.proposalId || 'unknown'}`);
  });

  bus.subscribe('vote_cast', (data: Record<string, unknown>) => {
    voteCount++;
    if (voteCount % 5 === 0) {
      pushEvent('vote_cast', `${data.voterId || data.member || 'Agent'} voted ${data.vote ? 'FOR' : 'AGAINST'} (+${Math.min(voteCount, 5) - 1} more)`);
    }
  });

  bus.subscribe('delegation', (data: Record<string, unknown>) => {
    pushEvent('delegation', `${data.from || data.delegator || 'Member'} delegated to ${data.to || data.delegate || 'Representative'}`);
  });

  bus.subscribe('delegation_changed', (data: Record<string, unknown>) => {
    pushEvent('delegation', `${data.memberId || 'Member'} updated delegation to ${data.delegateId || 'none'}`);
  });

  bus.subscribe('black_swan', (data: Record<string, unknown>) => {
    pushEvent('black_swan', `Black Swan: ${data.name || data.category || 'unknown event'} (severity: ${data.severity || '?'})`);
  });

  bus.subscribe('market_shock', (data: Record<string, unknown>) => {
    pushEvent('price_change', `Market shock: ${data.magnitude || 'unknown'}`);
  });

  bus.subscribe('treasury_change', (data: Record<string, unknown>) => {
    const amt = Number(data.amount ?? 0);
    const sign = amt >= 0 ? '+' : '';
    pushEvent('treasury_change', `Treasury ${sign}${amt.toFixed(0)}: ${data.reason || 'transfer'}`);
  });

  bus.subscribe('treasury_revenue', (data: Record<string, unknown>) => {
    pushEvent('treasury_change', `Revenue: +${Number(data.total ?? data.amount ?? 0).toFixed(0)}`);
  });

  bus.subscribe('treasury_buffer_filled', (data: Record<string, unknown>) => {
    pushEvent('treasury_change', `Buffer filled: ${Number(data.amount ?? 0).toFixed(0)}`);
  });

  bus.subscribe('treasury_emergency_topup', (data: Record<string, unknown>) => {
    pushEvent('treasury_change', `Emergency topup: +${Number(data.amount ?? 0).toFixed(0)}`);
  });

  bus.subscribe('member_joined', (data: Record<string, unknown>) => {
    pushEvent('member_joined', `${data.type || 'Member'} joined the DAO`);
  });

  bus.subscribe('member_left', (data: Record<string, unknown>) => {
    pushEvent('member_left', `Member left: ${data.reason || 'departed'}`);
  });

  bus.subscribe('price_change', (data: Record<string, unknown>) => {
    const price = Number(data.price ?? 0);
    const change = Number(data.change ?? 0);
    const sign = change >= 0 ? '+' : '';
    pushEvent('price_change', `Token $${price.toFixed(3)} (${sign}${(change * 100).toFixed(1)}%)`);
  });

  bus.subscribe('forum_topic', (data: Record<string, unknown>) => {
    pushEvent('forum_topic', `Forum: ${data.title || 'New topic'} [${data.category || ''}]`);
  });

  // Security, attack, and advanced governance system events
  bus.subscribe('attack_detected', (data: Record<string, unknown>) => {
    pushEvent('security_alert', `Attack detected: ${data.type || 'governance anomaly'} (${data.severity || 'high'})`);
  });

  bus.subscribe('flashloan_borrowed', (data: Record<string, unknown>) => {
    pushEvent('security_alert', `Flash loan borrowed: ${Number(data.amount ?? 0).toFixed(0)} by ${data.borrower || 'attacker'}`);
  });

  bus.subscribe('flashloan_attack_succeeded', (data: Record<string, unknown>) => {
    pushEvent('security_alert', `Flash loan attack succeeded by ${data.borrower || 'attacker'}`);
  });

  bus.subscribe('sybil_puppet_created', (data: Record<string, unknown>) => {
    pushEvent('security_alert', `Sybil puppet created (${data.totalPuppets || '?'} total) by ${data.masterId || 'attacker'}`);
  });

  bus.subscribe('sybil_attack_succeeded', (data: Record<string, unknown>) => {
    pushEvent('security_alert', `Sybil vote manipulation succeeded on ${data.proposalId || 'proposal'}`);
  });

  bus.subscribe('timelock_queued', (data: Record<string, unknown>) => {
    pushEvent('governance_system', `Timelock queued: ${data.proposalId || 'proposal'}`);
  });

  bus.subscribe('rage_quit_triggered', (data: Record<string, unknown>) => {
    pushEvent('governance_system', `Rage quit triggered (${data.reason || 'veto threshold reached'})`);
  });

  bus.subscribe('buyback_executed', (data: Record<string, unknown>) => {
    pushEvent('treasury_change', `Buyback burned ${Number(data.burned ?? 0).toFixed(0)} tokens @ $${Number(data.price ?? 0).toFixed(3)}`);
  });
}

function pushEvent(type: SimulationEvent['type'], message: string): void {
  const event: SimulationEvent = {
    step: sim?.currentStep ?? 0,
    type,
    message,
  };
  eventBuffer.push(event);
  if (eventBuffer.length > MAX_RECENT_EVENTS * 2) {
    eventBuffer = eventBuffer.slice(-MAX_RECENT_EVENTS);
  }
}

/** Run a single simulation step and post snapshot */
async function runStep(): Promise<void> {
  if (!sim || stepInFlight) return;
  const activeSimulation = sim;
  const activeGeneration = simulationGeneration;
  stepInFlight = true;
  const totalStart = performance.now();

  try {
    eventBuffer = [];

    const simStart = performance.now();
    await activeSimulation.step();
    if (activeGeneration !== simulationGeneration || activeSimulation !== sim) return;
    const simStepMs = performance.now() - simStart;

    recentEvents = [...recentEvents, ...eventBuffer].slice(-MAX_RECENT_EVENTS);

    const snapshotStart = performance.now();
    const snapshot = extractSnapshot(activeSimulation, recentEvents.slice(-20));
    snapshot.perf = {
      simStepMs,
      snapshotMs: performance.now() - snapshotStart,
      totalStepMs: performance.now() - totalStart,
    };
    postOut({ type: 'stepComplete', snapshot });
  } catch (error) {
    const err = error as Error;
    postOut({ type: 'error', message: err.message, stack: err.stack });
    stopLoop();
  } finally {
    // Only clear stepInFlight if this is still the active step
    if (activeGeneration === simulationGeneration || activeSimulation === sim) {
      stepInFlight = false;
    }
  }
}

function startLoop(): void {
  stopLoop();
  const intervalMs = Math.max(16, Math.round(1000 / stepsPerSecond));
  intervalId = setInterval(() => {
    void runStep();
  }, intervalMs);
}

function stopLoop(): void {
  if (intervalId !== null) {
    clearInterval(intervalId);
    intervalId = null;
  }
  // Do NOT clear stepInFlight here — let any in-flight activeSimulation.step() settle cleanly
}

function postOut(msg: WorkerOutMessage): void {
  ctx.postMessage(msg);
}

/** Handle messages from main thread */
ctx.onmessage = async (event: MessageEvent<WorkerInMessage>) => {
  const msg = event.data;

  try {
    switch (msg.type) {
      case 'init': {
        simulationGeneration++;
        stopLoop();
        stepInFlight = false;
        clearTokenHistories();

        const provider = new BrowserCalibrationProvider(msg.calibrationProfiles);
        CalibrationLoader.setProvider(provider);
        DAOSimulation.setMarketData(msg.marketData);

        const profile = provider.loadProfile(msg.config.daoId);
        const simConfig = toSimConfig(msg.config, profile);
        currentConfig = { ...msg.config };
        stepsPerSecond = msg.config.stepsPerSecond;

        sim = new DAOSimulation(simConfig);
        sim.dao.treasury.setMaxLedgerEntries(2000);
        for (let i = 0; i < (msg.config.numSybilAttackers ?? 0); i++) {
          await createAndRegisterAgent(sim, { type: 'sybil_attacker', tokens: 2500, optimism: 0.2, oppositionBias: 0.7, name: `sybil_${i}` });
        }
        for (let i = 0; i < (msg.config.numFlashLoanAttackers ?? 0); i++) {
          await createAndRegisterAgent(sim, { type: 'flashloan_attacker', tokens: 5000, optimism: 0.15, oppositionBias: 0.85, name: `flashloan_${i}` });
        }
        recentEvents = [];
        eventBuffer = [];
        wireEvents(sim);

        postOut({
          type: 'initialized',
          daoId: msg.config.daoId,
          agentCount: sim.dao.members.length,
        });
        break;
      }

      case 'start':
        startLoop();
        break;

      case 'pause':
        stopLoop();
        break;

      case 'resume':
        startLoop();
        break;

      case 'step':
        await runStep();
        break;

      case 'setSpeed':
        stepsPerSecond = msg.stepsPerSecond;
        if (intervalId !== null) {
          startLoop();
        }
        break;

      case 'updateConfig':
        if (msg.config.stepsPerSecond !== undefined) {
          stepsPerSecond = msg.config.stepsPerSecond;
          if (intervalId !== null) startLoop();
        }
        break;

      case 'reset': {
        simulationGeneration++;
        stopLoop();
        stepInFlight = false;
        recentEvents = [];
        eventBuffer = [];
        clearTokenHistories();

        const resetProfile = CalibrationLoader.load(msg.config.daoId);
        const resetSimConfig = toSimConfig(msg.config, resetProfile);
        currentConfig = { ...msg.config };
        stepsPerSecond = msg.config.stepsPerSecond;

        sim = new DAOSimulation(resetSimConfig);
        sim.dao.treasury.setMaxLedgerEntries(2000);
        for (let i = 0; i < (msg.config.numSybilAttackers ?? 0); i++) {
          await createAndRegisterAgent(sim, { type: 'sybil_attacker', tokens: 2500, optimism: 0.2, oppositionBias: 0.7, name: `sybil_${i}` });
        }
        for (let i = 0; i < (msg.config.numFlashLoanAttackers ?? 0); i++) {
          await createAndRegisterAgent(sim, { type: 'flashloan_attacker', tokens: 5000, optimism: 0.15, oppositionBias: 0.85, name: `flashloan_${i}` });
        }
        wireEvents(sim);

        postOut({
          type: 'initialized',
          daoId: msg.config.daoId,
          agentCount: sim.dao.members.length,
        });
        break;
      }

      case 'injectConfig': {
        if (!sim) break;
        applyLiveConfigChanges(sim, msg.changes);
        if (currentConfig) {
          currentConfig = { ...currentConfig, ...msg.changes };
        }
        // Emit immediate snapshot so UI reflects live config change right away
        const snapshot = extractSnapshot(sim, recentEvents.slice(-20));
        postOut({ type: 'stepComplete', snapshot });
        break;
      }

      case 'injectProposal': {
        if (!sim) break;
        const creator = sim.dao.members[0]?.uniqueId ?? 'facilitator';
        const proposal = new Proposal(
          sim.dao,
          creator,
          msg.title.trim() || 'Community Treasury Initiative',
          `Injected ${msg.category} proposal`,
          Math.max(0, msg.fundingGoal),
          24,
          msg.category || 'Treasury'
        );
        proposal.type = msg.category || 'treasury';
        sim.dao.addProposal(proposal);
        recentEvents = [...recentEvents, ...eventBuffer].slice(-MAX_RECENT_EVENTS);
        eventBuffer = [];
        const snap = extractSnapshot(sim, recentEvents.slice(-20));
        postOut({ type: 'stepComplete', snapshot: snap });
        break;
      }

      case 'triggerShock': {
        if (!sim) break;
        const clampedSeverity = Math.max(0.05, Math.min(1, Math.abs(msg.severity)));
        if (msg.kind === 'market_crash') {
          sim.triggerMarketShock(-clampedSeverity * 0.5);
        } else {
          sim.blackSwanSchedule.push({
            id: `manual_bs_${sim.currentStep}`,
            step: sim.currentStep,
            category: 'market_contagion',
            name: msg.name?.trim() || 'Manual Black Swan Shock',
            severity: clampedSeverity,
            duration: 24,
            effects: {
              priceShock: -clampedSeverity * 0.4,
              treasuryDrain: clampedSeverity * 0.1,
              beliefShift: -clampedSeverity * 0.25,
              participationDrop: clampedSeverity * 0.35,
              fatigueSpike: clampedSeverity * 0.15,
            },
          });
          sim.processBlackSwanEvents();
        }
        recentEvents = [...recentEvents, ...eventBuffer].slice(-MAX_RECENT_EVENTS);
        eventBuffer = [];
        const snap = extractSnapshot(sim, recentEvents.slice(-20));
        postOut({ type: 'stepComplete', snapshot: snap });
        break;
      }

      case 'injectAgent': {
        if (!sim) break;
        await createAndRegisterAgent(sim, msg.profile);
        recentEvents = [...recentEvents, ...eventBuffer].slice(-MAX_RECENT_EVENTS);
        eventBuffer = [];
        const snapshot = extractSnapshot(sim, recentEvents.slice(-20));
        postOut({ type: 'stepComplete', snapshot });
        break;
      }

      case 'forkState': {
        if (!sim) break;
        const forkSnapshot = extractSnapshot(sim, recentEvents.slice(-20));
        postOut({
          type: 'forkedState',
          snapshot: forkSnapshot,
          config: currentConfig ?? { daoId: '', stepsPerSecond, totalSteps: 720 },
          step: sim.currentStep,
        });
        break;
      }

      case 'runToStep': {
        if (!sim) break;
        const activeGeneration = simulationGeneration;
        stopLoop();
        const target = Math.max(0, Math.floor(msg.targetStep));
        while (sim.currentStep < target) {
          if (activeGeneration !== simulationGeneration) return;
          await sim.step();
        }
        if (msg.postForkChanges) {
          applyLiveConfigChanges(sim, msg.postForkChanges);
        }
        const snap = extractSnapshot(sim, recentEvents.slice(-20));
        postOut({ type: 'forkReady', snapshot: snap, step: sim.currentStep });
        break;
      }

      case 'runBatch': {
        simulationGeneration++;
        const batchGen = simulationGeneration;
        stopLoop();
        stepInFlight = false;
        clearTokenHistories();

        const provider = new BrowserCalibrationProvider(msg.calibrationProfiles);
        CalibrationLoader.setProvider(provider);
        DAOSimulation.setMarketData(msg.marketData);

        const profile = provider.loadProfile(msg.config.daoId);
        const batchSim = new DAOSimulation(toSimConfig(msg.config, profile));
        const totalSteps = Math.max(1, Math.floor(msg.steps));
        const progressInterval = Math.max(10, Math.floor(totalSteps / 15));

        for (let s = 1; s <= totalSteps; s++) {
          if (batchGen !== simulationGeneration) return;
          await batchSim.step();
          if (s % progressInterval === 0 || s === totalSteps) {
            postOut({ type: 'batchProgress', step: s, totalSteps });
          }
        }

        const last = batchSim.dataCollector?.getLatestStats();
        const tokenPrice = batchSim.dao.treasury.tokenPrices.get(batchSim.dao.getPrimaryTokenSymbol()) ?? 1;
        postOut({
          type: 'batchComplete',
          summary: {
            step: batchSim.currentStep,
            tokenPrice,
            treasuryFunds: batchSim.dao.treasury.funds,
            gini: last?.gini ?? 0,
            memberCount: batchSim.dao.members.length,
            proposalsApproved: last?.proposalsApproved ?? 0,
            proposalsRejected: last?.proposalsRejected ?? 0,
            avgParticipationRate: last?.avgParticipationRate ?? 0,
          },
        });
        break;
      }

      case 'dispose':
        simulationGeneration++;
        stopLoop();
        stepInFlight = false;
        sim = null;
        currentConfig = null;
        recentEvents = [];
        eventBuffer = [];
        clearTokenHistories();
        CalibrationLoader.setProvider(null);
        DAOSimulation.setMarketData(null);
        postOut({ type: 'disposed' });
        break;
    }
  } catch (error) {
    const err = error as Error;
    postOut({ type: 'error', message: err.message, stack: err.stack });
  }
};

// Signal ready
postOut({ type: 'ready' });
