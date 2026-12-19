import { NextResponse } from 'next/server';
import { noStoreHeaders } from '@/lib/utils/http-safety';

export const dynamic = 'force-dynamic';

export function GET() {
  return NextResponse.json(
    { ok: true, service: 'daosimulator' },
    { headers: noStoreHeaders() }
  );
}
