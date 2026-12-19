'use client';

import type React from 'react';

export function EvidencePanel({
  title,
  empty,
  children,
}: {
  title: string;
  empty: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="evidence-card p-4">
      <h2 className="text-sm font-semibold mb-2">{title}</h2>
      {empty ? (
        <p className="text-xs text-[var(--sim-text-muted)]">No verified artifact for this view.</p>
      ) : (
        children
      )}
    </section>
  );
}

export function EvidenceState({
  title,
  detail,
  action,
}: {
  title: string;
  detail: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="h-full flex items-center justify-center bg-[var(--sim-bg)] p-6">
      <div className="evidence-card p-6 max-w-lg text-center">
        <h1 className="font-semibold">{title}</h1>
        <p className="text-sm text-[var(--sim-text-muted)] mt-2">{detail}</p>
        {action && <div className="mt-4">{action}</div>}
      </div>
    </div>
  );
}

export function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function arrayOfRecords(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.map(asRecord).filter((item): item is Record<string, unknown> => item !== null)
    : [];
}

export function formatEvidenceNumber(value: unknown): string {
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  if (Math.abs(number) < 0.001 && number !== 0) return number.toExponential(2);
  return number.toFixed(3);
}

export function formatInterval(value: unknown): string {
  const interval = asRecord(value);
  return interval
    ? `[${formatEvidenceNumber(interval.lower)}, ${formatEvidenceNumber(interval.upper)}]`
    : '[—, —]';
}
