import { describe, expect, it } from 'vitest';
import { annualRateToStepRate } from '../lib/research/economic-assumptions';

describe('economic time assumptions', () => {
  it('converts an annual rate so compounding over the declared year is exact', () => {
    const perStep = annualRateToStepRate(0.18, 360);
    expect(Math.pow(1 + perStep, 360)).toBeCloseTo(1.18, 12);
  });

  it('uses zero per-step yield for a zero annual assumption', () => {
    expect(annualRateToStepRate(0, 360)).toBe(0);
  });

  it('rejects invalid annual rates and time bases', () => {
    expect(() => annualRateToStepRate(-0.1, 360)).toThrow(/annualRate/);
    expect(() => annualRateToStepRate(0.1, 0)).toThrow(/stepsPerYear/);
    expect(() => annualRateToStepRate(Number.NaN, 360)).toThrow(/annualRate/);
  });
});
