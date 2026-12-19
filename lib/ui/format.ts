/**
 * Shared UI number, currency, and percentage formatting utilities.
 */

export function formatMoney(value: number | undefined, fallback = '--'): string {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}$${(abs / 1_000_000_000).toFixed(1)}B`;
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(1)}K`;
  return `${sign}$${abs.toFixed(0)}`;
}

export function compactNumber(value: number | undefined, fallback = '—'): string {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return value.toFixed(0);
}

export function formatPct(value: number | undefined, digits = 0, fallback = '—'): string {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return `${(value * 100).toFixed(digits)}%`;
}

export function formatSigned(value: number | undefined, digits = 1, fallback = '--'): string {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return `${value > 0 ? '+' : ''}${value.toFixed(digits)}`;
}

export function formatNumber(value: unknown, digits = 3, fallback = '—'): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  if (Math.abs(value) >= 1000) return value.toLocaleString(undefined, { maximumFractionDigits: 1 });
  return Number.isInteger(value) ? String(value) : value.toFixed(digits);
}
