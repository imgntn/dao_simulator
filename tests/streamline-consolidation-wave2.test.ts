import { describe, it, expect } from 'vitest';
import { mkdtempSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { formatMoney, compactNumber, formatPct, formatSigned, formatNumber } from '@/lib/ui/format';
import { resolveAgentClass, AGENT_CLASS_MAP } from '@/lib/agents/registry';
import { ARCHETYPE_DISPLAY_META } from '@/lib/agents/archetype-metadata';
import { createDefaultLearningMixin } from '@/lib/agents/learning';
import { settings } from '@/lib/config/settings';
import { clampZoom, clampPan, screenToWorld, pickNearestWorldPoint, getVisibleSceneBounds, SANCTUM_VIEWBOX } from '@/components/simulation/sanctum/sanctum-camera';
import { resolveSafeResultPath, readJsonResult } from '@/lib/research/results-repository';
import { writeJsonAtomic, readJsonCheckpoint, removeCheckpointFile } from '@/lib/research/checkpoint-io';
import { getMessages } from '@/lib/i18n/get-messages';

describe('Streamlining & Consolidation Wave 2', () => {
  it('lib/ui/format formats currency, compact numbers, percentages, and signed deltas', () => {
    expect(formatMoney(1_500_000)).toBe('$1.5M');
    expect(formatMoney(25_400)).toBe('$25.4K');
    expect(formatMoney(-250)).toBe('-$250');
    expect(formatMoney(undefined)).toBe('--');
    expect(compactNumber(12_300)).toBe('12.3K');
    expect(formatPct(0.425, 1)).toBe('42.5%');
    expect(formatSigned(3.25, 1)).toBe('+3.3');
    expect(formatNumber(0.12345, 3)).toBe('0.123');
  });

  it('lib/agents/registry resolves normalized agent type keys cleanly', () => {
    expect(Object.keys(AGENT_CLASS_MAP).length).toBeGreaterThanOrEqual(25);
    expect(resolveAgentClass('sybil_attacker')).toBe(AGENT_CLASS_MAP.sybilattacker);
    expect(resolveAgentClass('GovernanceWhale')).toBe(AGENT_CLASS_MAP.governancewhale);
    expect(ARCHETYPE_DISPLAY_META.whale.short).toBe('WHALE');
  });

  it('createDefaultLearningMixin builds a configured LearningMixin with overrides', () => {
    const mixin = createDefaultLearningMixin(settings, { qBounds: [-25, 25] });
    expect(mixin.getConfig().learningRate).toBe(settings.learning_global_learning_rate);
    expect(mixin.getConfig().qBounds).toEqual([-25, 25]);
  });

  it('sanctum-camera clamps zoom/pan, projects screenToWorld, and picks nearest entity', () => {
    expect(clampZoom(10)).toBe(3.2);
    expect(clampZoom(0.1)).toBe(0.55);
    expect(clampPan(5000, -5000, 1)).toEqual({ x: 640, y: -640 });
    const world = screenToWorld(640, 380, { left: 0, top: 0, width: 1280, height: 760 }, { zoom: 1, panX: 0, panY: 0 });
    expect(world).toEqual({ x: 0, y: 0 });
    const picked = pickNearestWorldPoint([{ id: 'a', x: 5, y: 5 }, { id: 'b', x: 100, y: 100 }], 0, 0, 20);
    expect(picked?.id).toBe('a');

    // Zoomed viewport bounds must stay centered around (0, 0), not shifted by VIEWBOX.x (-500)
    const zoomed = getVisibleSceneBounds(1000, 640, 2.0, { x: 0, y: 0 });
    expect(zoomed.x + zoomed.width / 2).toBeCloseTo(0, 5);
    expect(zoomed.y + zoomed.height / 2).toBeCloseTo(0, 5);
    expect(zoomed.width).toBeCloseTo(SANCTUM_VIEWBOX.width / 2, 5);
    expect(zoomed.height).toBeCloseTo(SANCTUM_VIEWBOX.height / 2, 5);
  });

  it('results-repository blocks path traversal and handles missing JSON safely', () => {
    const root = join(tmpdir(), 'dao-sim-results-test');
    expect(resolveSafeResultPath(['..', 'etc', 'passwd'], root)).toBeNull();
    expect(resolveSafeResultPath(['exp-01', 'summary.json'], root)).toContain('exp-01');
    expect(readJsonResult(join(root, 'does-not-exist.json'))).toBeNull();
  });

  it('checkpoint-io performs atomic write, read, and removal', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dao-sim-ckpt-'));
    const file = join(dir, 'checkpoint.json');
    try {
      writeJsonAtomic(file, { step: 42, ok: true });
      const loaded = readJsonCheckpoint<{ step: number; ok: boolean }>(file);
      expect(loaded).toEqual({ step: 42, ok: true });
      expect(removeCheckpointFile(file)).toBe(true);
      expect(readJsonCheckpoint(file)).toBeNull();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('getMessages deep-merges non-English locales over English fallback without missing keys', () => {
    const en = getMessages('en');
    for (const locale of ['es', 'zh', 'ja'] as const) {
      const m = getMessages(locale);
      for (const key of Object.keys(en)) {
        expect((m as unknown as Record<string, unknown>)[key]).toBeDefined();
      }
    }
  });
});
