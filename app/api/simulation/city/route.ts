import { NextRequest, NextResponse } from 'next/server';
import { DAOCity } from '@/lib/engine/dao-city';
import { DEFAULT_CITY_CONFIG } from '@/lib/types/dao-city';
import { setSeed } from '@/lib/utils/random';
import { createRateLimiter, getClientIdentifier } from '@/lib/utils/rate-limit';
import { noStoreHeaders } from '@/lib/utils/http-safety';

export const runtime = 'nodejs';

const cityRateLimiter = createRateLimiter(20, 60_000, 'api-city');

/**
 * Lightweight Multi-DAO Ecosystem (`DAOCity`) simulation preview endpoint.
 * Runs a bounded deterministic multi-DAO federation (max 60 steps) and returns
 * per-DAO treasury, governance, and inter-DAO collaboration summaries.
 */
export async function POST(request: NextRequest) {
  const clientId = getClientIdentifier(request);
  const limit = await cityRateLimiter.check(clientId);
  if (limit.limited) {
    return NextResponse.json(
      { error: 'Rate limit exceeded. Try again shortly.' },
      { status: 429, headers: noStoreHeaders({ 'Retry-After': String(limit.retryAfter ?? 60) }) }
    );
  }
  await cityRateLimiter.record(clientId);

  let body: { steps?: number; seed?: number } = {};
  try {
    body = (await request.json()) as { steps?: number; seed?: number };
  } catch {
    // default parameters
  }

  const steps = Math.max(5, Math.min(60, Math.floor(body.steps ?? 24)));
  const seed = Number.isFinite(body.seed) ? Math.floor(body.seed!) : 42;

  try {
    setSeed(seed);
    const city = new DAOCity({
      ...DEFAULT_CITY_CONFIG,
      bridgesEnabled: true,
      enableInterDAOProposals: true,
      daos: [
        {
          id: 'core_protocol',
          name: 'Core Protocol DAO',
          tokenSymbol: 'CORE',
          initialTreasuryFunding: 500_000,
          governanceRule: 'quadratic',
          color: '#22d3ee',
          agentCounts: {
            num_developers: 4,
            num_investors: 4,
            num_governance_experts: 2,
          },
        },
        {
          id: 'grants_guild',
          name: 'Ecosystem Grants Guild',
          tokenSymbol: 'GRNT',
          initialTreasuryFunding: 300_000,
          governanceRule: 'majority',
          color: '#a855f7',
          agentCounts: {
            num_developers: 5,
            num_delegators: 4,
            num_proposal_creators: 3,
          },
        },
        {
          id: 'security_council',
          name: 'Security Council DAO',
          tokenSymbol: 'SEC',
          initialTreasuryFunding: 250_000,
          governanceRule: 'supermajority',
          color: '#f59e0b',
          agentCounts: {
            num_validators: 4,
            num_risk_managers: 3,
            num_governance_experts: 2,
          },
        },
      ],
    });

    for (let i = 0; i < steps; i++) {
      await city.step();
    }

    const cityState = city.getState();
    const daos = city.getAllDAOs().map((dao) => ({
      id: dao.daoId,
      name: dao.name,
      tokenSymbol: dao.getPrimaryTokenSymbol(),
      members: dao.members.length,
      proposals: dao.proposals.length,
      approved: dao.proposals.filter(p => p.status === 'approved').length,
      treasuryFunds: Math.round(dao.treasury.funds),
      tokenPrice: Number((dao.treasury.getTokenPrice(dao.getPrimaryTokenSymbol()) || 1).toFixed(3)),
    }));

    return NextResponse.json(
      {
        seed,
        steps,
        daos,
        interDAOProposals: cityState.interDaoProposals?.length ?? 0,
        bridges: cityState.bridges?.length ?? 0,
      },
      { headers: noStoreHeaders() }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'DAOCity preview failed' },
      { status: 500, headers: noStoreHeaders() }
    );
  }
}
