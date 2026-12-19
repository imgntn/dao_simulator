/**
 * Declarative API Route Guard
 *
 * Consolidates rate limiting, optional API auth, no-store headers, and
 * structured JSON error responses across app/api/** routes.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { createRateLimiter, getClientIdentifier } from './rate-limit';
import { noStoreHeaders } from './http-safety';

export interface ApiGuardOptions {
  /** Require API_KEY auth via requireAuth (default false) */
  auth?: boolean;
  /** Optional rate-limit policy */
  rateLimit?: {
    prefix: string;
    maxRequests: number;
    windowMs: number;
  };
  /** Attach Cache-Control: no-store headers (default true) */
  noStore?: boolean;
}

export function withApiGuard<TContext = unknown>(
  options: ApiGuardOptions,
  handler: (request: NextRequest, context?: TContext) => Promise<Response> | Response
) {
  const limiter = options.rateLimit
    ? createRateLimiter(
        options.rateLimit.maxRequests,
        options.rateLimit.windowMs,
        options.rateLimit.prefix
      )
    : null;

  return async function guardedRoute(request: NextRequest, context?: TContext): Promise<Response> {
    if (limiter) {
      const clientId = getClientIdentifier(request);
      const limit = await limiter.check(clientId);
      if (limit.limited) {
        return NextResponse.json(
          { error: 'Rate limit exceeded. Try again shortly.' },
          {
            status: 429,
            headers: noStoreHeaders({ 'Retry-After': String(limit.retryAfter ?? 60) }),
          }
        );
      }
      await limiter.record(clientId);
    }

    if (options.auth) {
      const authError = await requireAuth(request);
      if (authError) return authError;
    }

    try {
      const response = await handler(request, context);
      if (options.noStore !== false) {
        for (const [k, v] of Object.entries(noStoreHeaders())) {
          if (!response.headers.has(k)) {
            response.headers.set(k, v);
          }
        }
      }
      return response;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Internal server error';
      return NextResponse.json(
        { error: message },
        { status: 500, headers: options.noStore !== false ? noStoreHeaders() : undefined }
      );
    }
  };
}
