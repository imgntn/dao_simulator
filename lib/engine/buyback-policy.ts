/**
 * Treasury Buyback Policy
 *
 * Extracted from DAOSimulation to isolate AMM-routed buybacks and price support.
 */

import type { DAO } from '../data-structures/dao';
import type { EventBus } from '../utils/event-bus';
import * as constants from '../config/constants';

export function executeTreasuryBuybacks(
  dao: DAO,
  eventBus: EventBus,
  currentStep: number,
  stableSymbol: string = 'USDC'
): number {
  const treasury = dao.treasury;
  const token = dao.getPrimaryTokenSymbol();
  const price = treasury.getTokenPrice(token);
  const funds = treasury.funds;

  const policy = dao.treasuryPolicy;
  const minReserve = policy.enabled
    ? policy.targetReserve
    : constants.MIN_TREASURY_RESERVE;
  const available = Math.max(0, funds - minReserve);
  const maxSpend = policy.enabled
    ? available * policy.maxSpendFraction
    : funds * constants.BUYBACK_PERCENTAGE;

  if (
    funds < constants.BUYBACK_FUND_THRESHOLD ||
    price >= constants.BUYBACK_PRICE_THRESHOLD ||
    available <= 0
  ) {
    return 0;
  }

  const buybackAmount = Math.min(funds * constants.BUYBACK_PERCENTAGE, maxSpend);

  // Route buyback through primary/stable AMM pool when treasury holds stablecoin
  const stableBal = treasury.getTokenBalance(stableSymbol);
  let boughtFromPool = 0;
  if (stableBal > 0) {
    const poolKey = `${token}-${stableSymbol}`;
    const reverseKey = `${stableSymbol}-${token}`;
    const pool = treasury.pools.get(poolKey) ?? treasury.pools.get(reverseKey);
    if (pool) {
      const stableSpend = Math.min(stableBal * 0.2, buybackAmount * Math.max(price, 0.01));
      if (stableSpend > 0) {
        const withdrawnStable = treasury.withdraw(stableSymbol, stableSpend, currentStep, {
          source: 'treasury:liquid',
          destination: `amm:${poolKey}`,
          event: 'treasury_buyback_swap_in',
        });
        boughtFromPool = pool.swap(stableSymbol, withdrawnStable, currentStep);
        if (boughtFromPool > 0) {
          treasury.deposit(token, boughtFromPool, currentStep, {
            source: `amm:${poolKey}`,
            destination: 'treasury:liquid',
            event: 'treasury_buyback_swap_out',
          });
        }
      }
    }
  }

  const burnTarget = boughtFromPool > 0 ? boughtFromPool : buybackAmount;
  const burned = treasury.burnTokens(token, burnTarget, currentStep, {
    source: 'treasury:liquid',
    destination: 'protocol:buyback_burn_sink',
    event: 'treasury_buyback_burn',
  });

  if (burned > 0 && price > 0) {
    const supply = Math.max(1000, treasury.getTokenBalance(token) + burned);
    const lift = Math.min(0.03, (burned / supply) * 0.5);
    treasury.updateTokenPrice(token, price * (1 + lift));
  }

  eventBus.publish('buyback_executed', {
    step: currentStep,
    amount: burnTarget,
    burned,
    boughtFromPool,
    price: treasury.getTokenPrice(token),
  });

  return burned;
}
