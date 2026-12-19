/**
 * Locale-aware message loader.
 *
 * Uses a synchronous import map — all 4 locale bundles are available at
 * build time. At this scale (~713 strings) dynamic import adds async
 * complexity for no real benefit.
 */

import type { Messages } from './types';
import type { Locale } from './config';
import { messages as en } from './messages/en';
import { messages as es } from './messages/es';
import { messages as zh } from './messages/zh';
import { messages as ja } from './messages/ja';

function deepMergeFallback<T>(base: T, override: unknown): T {
  if (!override || typeof override !== 'object' || Array.isArray(override)) {
    return (override ?? base) as T;
  }
  if (!base || typeof base !== 'object' || Array.isArray(base)) {
    return override as T;
  }
  const result: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [key, val] of Object.entries(override as Record<string, unknown>)) {
    if (val !== undefined) {
      result[key] = key in result ? deepMergeFallback(result[key], val) : val;
    }
  }
  return result as T;
}

const messageMap: Record<Locale, Messages> = {
  en,
  es: deepMergeFallback(en, es),
  zh: deepMergeFallback(en, zh),
  ja: deepMergeFallback(en, ja),
};

export function getMessages(locale: Locale): Messages {
  return messageMap[locale] ?? messageMap.en;
}
