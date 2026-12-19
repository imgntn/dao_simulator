// Transitive Delegation Resolver
// Handles delegation chain resolution for voting power calculation

import type { DAOMember } from '../agents/base';

/**
 * DelegationResolver provides utilities for resolving transitive delegation chains.
 *
 * In liquid democracy, voting power flows through delegation chains:
 * A -> B -> C means A delegates to B, B delegates to C, and C votes with accumulated power.
 *
 * Key features:
 * - Transitive power accumulation: C can vote with A's + B's + C's tokens
 * - Cycle detection at any depth: Prevents A -> B -> C -> A
 * - Snapshot-compatible: Works with voting power snapshots
 * - Per-step memoization: Caches voting power calculations within a step for 2-3x speedup
 */
export class DelegationResolver {
  // Per-step memoization cache for voting power calculations
  // Cleared at the start of each step to ensure fresh calculations
  private static votingPowerCache = new Map<string, number>();
  private static cacheStep = -1;
  private static cacheDaoId = '';

  // Configurable delegation parameters
  /** Maximum delegation chain depth (0 = unlimited) */
  static maxDepth: number = 0;
  /** Power decay per hop in delegation chain (0 = no decay, 0.1 = 10% per hop) */
  static decayPerHop: number = 0;
  private static daoConfigs = new Map<string, { maxDepth: number; decayPerHop: number }>();

  static configureForDao(daoId: string, maxDepth: number, decayPerHop: number): void {
    this.daoConfigs.set(daoId, { maxDepth, decayPerHop });
    this.votingPowerCache.clear();
  }

  static clearDaoConfig(daoId: string): void {
    this.daoConfigs.delete(daoId);
  }

  private static getEffectiveConfig(daoId: string): { maxDepth: number; decayPerHop: number } {
    const cfg = this.daoConfigs.get(daoId);
    return cfg ?? { maxDepth: this.maxDepth, decayPerHop: this.decayPerHop };
  }

  /**
   * Clear the voting power cache. Call this at step boundaries.
   */
  static clearCache(): void {
    this.votingPowerCache.clear();
    this.daoConfigs.clear();
    this.cacheStep = -1;
    this.cacheDaoId = '';
  }

  /**
   * Invalidate cache for a specific member. Call when their delegation state changes.
   */
  static invalidateMember(memberId: string): void {
    // For simplicity, clear the entire cache on any delegation change
    // A more sophisticated approach would track dependency chains
    this.votingPowerCache.clear();
  }

  /**
   * Update cache step (called by simulation at step start)
   */
  static setCurrentStep(step: number, daoId: string = 'default'): void {
    if (this.cacheStep !== step || this.cacheDaoId !== daoId) {
      this.votingPowerCache.clear();
      this.cacheStep = step;
      this.cacheDaoId = daoId;
    }
  }
  /**
   * Resolve total voting power including all transitive delegations.
   *
   * This calculates the effective voting power a member has when they vote,
   * including their own tokens/stake plus all tokens delegated to them
   * (directly or transitively through other delegators).
   *
   * Note: When delegation occurs via delegate(), tokens are transferred from
   * the delegator to the delegations map (delegator loses tokens). So we count:
   * - Member's own tokens + staked tokens
   * - Delegated amounts from each delegator
   * - Transitive: delegated amounts that delegators received from their delegators
   *
   * Performance: Uses per-step memoization for 2-3x speedup on delegation-heavy simulations.
   *
   * @param member - The member to calculate voting power for
   * @param visited - Set of already-visited member IDs (for cycle detection)
   * @returns Total voting power including delegated tokens
   */
  static resolveVotingPower(member: DAOMember): number {
    // Cache key includes daoId for multi-DAO isolation
    const cacheKey = `${member.daoId}:${member.uniqueId}`;

    // Check memoization cache first
    if (this.votingPowerCache.has(cacheKey)) {
      return this.votingPowerCache.get(cacheKey)!;
    }

    const result = this.resolveVotingPowerUncached(member, new Set());

    // Cache result
    this.votingPowerCache.set(cacheKey, result);

    return result;
  }

  private static resolveVotingPowerUncached(member: DAOMember, visited: Set<string>, depth: number = 0): number {
    // Cycle detection: if we've seen this member, don't count again
    if (visited.has(member.uniqueId)) {
      return 0;
    }
    visited.add(member.uniqueId);

    // Start with member's own voting power (tokens + staked tokens)
    let totalPower = member.tokens + member.stakedTokens;

    const { maxDepth, decayPerHop } = this.getEffectiveConfig(member.daoId);

    // Check depth limit
    if (maxDepth > 0 && depth >= maxDepth) {
      return totalPower; // Don't traverse further
    }

    // Calculate decay factor for this hop
    const decayFactor = decayPerHop > 0
      ? Math.pow(1 - decayPerHop, depth)
      : 1;

    // Add power from all delegators (members who delegated TO this member)
    // This is stored in the delegates array
    for (const delegator of member.delegates) {
      // Get the amount this delegator delegated to this member (TOKEN delegation)
      const delegatedAmount = delegator.delegations.get(member.uniqueId) || 0;

      if (delegatedAmount > 0) {
        // TOKEN DELEGATION: Add the delegated amount with decay applied
        totalPower += delegatedAmount * decayFactor;
      } else if (delegator.representative === member) {
        // LIQUID DELEGATION: Add delegator's full voting power with decay
        totalPower += (delegator.tokens + delegator.stakedTokens) * decayFactor;
      }

      // For transitive chains, we need to get what was delegated TO the delegator
      totalPower += this.getReceivedDelegations(delegator, visited, depth + 1);
    }

    return totalPower;
  }

  /**
   * Get the total amount of tokens delegated TO a member (not their own tokens).
   * Used for transitive delegation calculation.
   */
  private static getReceivedDelegations(member: DAOMember, visited: Set<string>, depth: number = 1): number {
    const { maxDepth, decayPerHop } = this.getEffectiveConfig(member.daoId);

    // Check depth limit
    if (maxDepth > 0 && depth >= maxDepth) {
      return 0;
    }

    const decayFactor = decayPerHop > 0
      ? Math.pow(1 - decayPerHop, depth)
      : 1;

    let total = 0;

    for (const delegator of member.delegates) {
      if (visited.has(delegator.uniqueId)) {
        continue;
      }

      const delegatedAmount = delegator.delegations.get(member.uniqueId) || 0;
      if (delegatedAmount > 0) {
        total += delegatedAmount * decayFactor;
      } else if (delegator.representative === member) {
        total += (delegator.tokens + delegator.stakedTokens) * decayFactor;
      }

      // Recursively get what was delegated to the delegator
      // Pass the SAME visited set to prevent double-counting in diamond patterns
      visited.add(delegator.uniqueId);
      total += this.getReceivedDelegations(delegator, visited, depth + 1);
    }

    return total;
  }

  /**
   * Get the representative chain for a member (who they delegate to, transitively).
   *
   * Follows the representative pointer to build the full delegation chain.
   * For example: A -> B -> C returns [A, B, C] when called on A.
   *
   * @param member - The starting member
   * @returns Array of members in the delegation chain
   */
  static getDelegationChain(member: DAOMember): DAOMember[] {
    const chain: DAOMember[] = [];
    let current: DAOMember | null = member;
    const visited = new Set<string>();

    while (current && !visited.has(current.uniqueId)) {
      visited.add(current.uniqueId);
      chain.push(current);

      // Follow the representative chain (field is now in base DAOMember class)
      current = current.representative;
    }

    return chain;
  }

  /**
   * Get the terminal representative for a member (end of delegation chain).
   *
   * Follows the representative chain to find who will actually cast the vote.
   *
   * @param member - The starting member
   * @returns The terminal representative (or the member itself if no delegation)
   */
  static getTerminalRepresentative(member: DAOMember): DAOMember {
    const chain = this.getDelegationChain(member);
    return chain[chain.length - 1];
  }

  /**
   * Check if delegating from one member to another would create a cycle.
   *
   * A cycle occurs when the target's delegation chain leads back to the source.
   * For example: If A -> B -> C exists, then C -> A would create a cycle.
   *
   * @param from - The member who wants to delegate
   * @param to - The intended delegation target
   * @returns true if delegation would create a cycle
   */
  static wouldCreateCycle(from: DAOMember, to: DAOMember): boolean {
    // Check if 'to' already leads back to 'from' through its representative chain
    const visited = new Set<string>();
    let current: DAOMember | null = to;

    while (current) {
      // If we've already visited this node, there's an existing cycle (but not involving 'from')
      if (visited.has(current.uniqueId)) {
        return false;
      }

      // If we reach 'from', then adding from -> to would create a cycle
      if (current.uniqueId === from.uniqueId) {
        return true;
      }

      visited.add(current.uniqueId);

      // Follow the representative chain (field is now in base DAOMember class)
      current = current.representative;
    }

    // Also check if 'to' has delegated to 'from' (direct circular delegation)
    if (to.delegations.has(from.uniqueId)) {
      return true;
    }

    // Check transitive delegations from 'to'
    for (const [delegateId] of to.delegations) {
      const delegateMember = from.model?.dao?.members.find(m => m.uniqueId === delegateId);
      if (delegateMember && this.wouldCreateCycleViaDelegate(from, delegateMember, new Set([to.uniqueId]))) {
        return true;
      }
    }

    return false;
  }

  /**
   * Helper to check cycle through delegate chain.
   */
  private static wouldCreateCycleViaDelegate(
    from: DAOMember,
    current: DAOMember,
    visited: Set<string>
  ): boolean {
    if (visited.has(current.uniqueId)) {
      return false;
    }
    if (current.uniqueId === from.uniqueId) {
      return true;
    }
    visited.add(current.uniqueId);

    for (const [delegateId] of current.delegations) {
      const delegateMember = from.model?.dao?.members.find(m => m.uniqueId === delegateId);
      if (delegateMember && this.wouldCreateCycleViaDelegate(from, delegateMember, visited)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Calculate voting power for a snapshot (at proposal creation time).
   *
   * This version takes a snapshot map of member IDs to their base voting power,
   * allowing for point-in-time voting power calculation.
   *
   * @param memberId - The member to calculate power for
   * @param baseSnapshot - Map of member IDs to their base voting power
   * @param delegatesMap - Map of member IDs to their delegators' IDs
   * @param delegationsMap - Map of member IDs to their delegation amounts (memberId -> delegateId -> amount)
   * @param visited - Set of already-visited member IDs
   * @returns Total voting power at snapshot time
   */
  static resolveSnapshotVotingPower(
    memberId: string,
    baseSnapshot: Map<string, number>,
    delegatesMap: Map<string, string[]>,
    delegationsMap: Map<string, Map<string, number>>,
    visited: Set<string> = new Set()
  ): number {
    if (visited.has(memberId)) {
      return 0;
    }
    visited.add(memberId);

    // Start with base voting power from snapshot
    let totalPower = baseSnapshot.get(memberId) || 0;

    // Add power from delegators
    const delegatorIds = delegatesMap.get(memberId) || [];
    for (const delegatorId of delegatorIds) {
      const delegatorDelegations = delegationsMap.get(delegatorId);
      const delegatedAmount = delegatorDelegations?.get(memberId) || 0;

      if (delegatedAmount > 0) {
        totalPower += delegatedAmount;
      }

      // Recursively add transitive delegations
      totalPower += this.resolveSnapshotVotingPower(
        delegatorId,
        baseSnapshot,
        delegatesMap,
        delegationsMap,
        visited
      );
    }

    return totalPower;
  }

  /**
   * Get all members who have delegated to a given member (transitively).
   *
   * @param member - The member to find delegators for
   * @param visited - Set of already-visited member IDs
   * @returns Array of all delegators (direct and transitive)
   */
  static getAllDelegators(member: DAOMember, visited: Set<string> = new Set()): DAOMember[] {
    const delegators: DAOMember[] = [];

    if (visited.has(member.uniqueId)) {
      return delegators;
    }
    visited.add(member.uniqueId);

    for (const delegator of member.delegates) {
      if (!visited.has(delegator.uniqueId)) {
        delegators.push(delegator);
        // Recursively get delegators of delegators
        delegators.push(...this.getAllDelegators(delegator, visited));
      }
    }

    return delegators;
  }
}
