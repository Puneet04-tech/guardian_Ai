import { describe, expect, it } from 'vitest';
import { runEvaluation } from '../evals/run.ts';

describe('evals/benchmark', () => {
  it('meets baseline detection and closed-loop patch verification thresholds', () => {
    const summary = runEvaluation();
    expect(summary.totalCases).toBeGreaterThanOrEqual(30);
    expect(summary.f1).toBeGreaterThanOrEqual(0.85);
    expect(summary.falsePositiveRate).toBeLessThanOrEqual(0.15);
    expect(summary.patchVerificationRate).toBeGreaterThanOrEqual(0.85);
  });
});
