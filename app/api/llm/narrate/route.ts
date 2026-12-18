import { NextRequest, NextResponse } from 'next/server';
import { createRateLimiter, getClientIdentifier } from '@/lib/utils/rate-limit';
import { noStoreHeaders } from '@/lib/utils/http-safety';

export const runtime = 'nodejs';

const narrateRateLimiter = createRateLimiter(30, 60_000, 'api-narrate');

let cachedHealth: { checkedAt: number; available: boolean; model: string } | null = null;

/**
 * Lightweight cached Ollama health check for UI status badge.
 */
export async function GET() {
  const ollamaBase = process.env.OLLAMA_URL || 'http://127.0.0.1:11434';
  const model = process.env.OLLAMA_NARRATOR_MODEL || 'llama3.2:latest';
  const now = Date.now();
  if (cachedHealth && now - cachedHealth.checkedAt < 30_000) {
    return NextResponse.json(
      { available: cachedHealth.available, model: cachedHealth.model },
      { headers: noStoreHeaders() }
    );
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1500);
  try {
    const res = await fetch(`${ollamaBase}/api/tags`, { signal: controller.signal });
    const available = res.ok;
    cachedHealth = { checkedAt: now, available, model };
    return NextResponse.json({ available, model }, { headers: noStoreHeaders() });
  } catch {
    cachedHealth = { checkedAt: now, available: false, model };
    return NextResponse.json({ available: false, model }, { headers: noStoreHeaders() });
  } finally {
    clearTimeout(timeout);
  }
}

interface NarrateEvent {
  step: number;
  type: string;
  message: string;
}

interface NarrateRequestBody {
  daoId?: string;
  governanceRule?: string;
  step?: number;
  treasuryFunds?: number;
  tokenPrice?: number;
  gini?: number;
  events?: NarrateEvent[];
}

/**
 * Optional local Ollama governance narrator endpoint.
 * Gracefully degrades with { available: false } when local Ollama is offline.
 */
export async function POST(request: NextRequest) {
  const clientId = getClientIdentifier(request);
  const limit = await narrateRateLimiter.check(clientId);
  if (limit.limited) {
    return NextResponse.json(
      { available: false, error: 'Rate limit exceeded' },
      { status: 429, headers: noStoreHeaders({ 'Retry-After': String(limit.retryAfter ?? 60) }) }
    );
  }
  await narrateRateLimiter.record(clientId);

  const ollamaBase = process.env.OLLAMA_URL || 'http://127.0.0.1:11434';
  const model = process.env.OLLAMA_NARRATOR_MODEL || 'llama3.2:latest';

  let body: NarrateRequestBody;
  try {
    body = (await request.json()) as NarrateRequestBody;
  } catch {
    return NextResponse.json({ available: false, error: 'Invalid JSON body' }, { status: 400, headers: noStoreHeaders() });
  }

  const events = Array.isArray(body.events) ? body.events.slice(-10) : [];
  if (events.length === 0) {
    return NextResponse.json(
      { available: true, dispatch: 'The Sanctum is quiet — advance a few steps to generate a governance dispatch.' },
      { headers: noStoreHeaders() }
    );
  }

  const eventLines = events.map(e => `Step ${e.step} [${e.type}]: ${e.message}`).join('\n');
  const prompt = [
    `You are the Chronicle Reporter inside a decentralized governance simulator.`,
    `DAO: ${body.daoId || 'generic'} | Rule: ${body.governanceRule || 'majority'} | Step: ${body.step ?? 0}`,
    `Treasury: ${Math.round(body.treasuryFunds ?? 0)} | Token: $${Number(body.tokenPrice ?? 1).toFixed(3)} | Gini: ${Number(body.gini ?? 0).toFixed(3)}`,
    `Recent events:\n${eventLines}`,
    `Write a crisp, insightful 2-sentence governance dispatch summarizing what just happened and why it matters. No markdown headers.`,
  ].join('\n');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(`${ollamaBase}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        stream: false,
        messages: [
          { role: 'system', content: 'You are a concise, vivid DAO governance analyst and chronicler.' },
          { role: 'user', content: prompt },
        ],
      }),
    });

    if (!res.ok) {
      return NextResponse.json(
        { available: false, reason: `Ollama returned HTTP ${res.status}` },
        { headers: noStoreHeaders() }
      );
    }

    const data = (await res.json()) as { message?: { content?: string } };
    const dispatch = data.message?.content?.trim();
    if (!dispatch) {
      return NextResponse.json({ available: false, reason: 'Empty model response' }, { headers: noStoreHeaders() });
    }

    return NextResponse.json(
      { available: true, model, dispatch },
      { headers: noStoreHeaders() }
    );
  } catch {
    return NextResponse.json(
      { available: false, reason: 'Local Ollama instance not reachable at ' + ollamaBase },
      { headers: noStoreHeaders() }
    );
  } finally {
    clearTimeout(timeout);
  }
}
