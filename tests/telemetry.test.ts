import { describe, expect, it } from 'vitest';
import { percentile, TelemetryCollector, wilson95CI } from '../server/telemetry.ts';

describe('server/telemetry', () => {
  it('computes accurate p50/p95/p99 percentiles', () => {
    const vals = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(percentile(vals, 50)).toBe(50);
    expect(percentile(vals, 95)).toBe(95);
    expect(percentile(vals, 99)).toBe(99);
  });

  it('aggregates tokens, costs, models, and failure modes', () => {
    const t = new TelemetryCollector();
    t.record({ provider: 'groq', model: 'openai/gpt-oss-20b', latencyMs: 500, inputTokens: 150, outputTokens: 100, status: 'ok' });
    t.record({ provider: 'groq', model: 'openai/gpt-oss-20b', latencyMs: 1200, inputTokens: 200, outputTokens: 150, status: 'rejected', errorCode: 'syntax-error' });
    t.record({ provider: 'groq', model: 'qwen/qwen3.8-27b', latencyMs: 900, inputTokens: 180, outputTokens: 120, status: 'ok' });

    const s = t.summarize();
    expect(s.totalCalls).toBe(3);
    expect(s.okCalls).toBe(2);
    expect(s.rejectedCalls).toBe(1);
    expect(s.latencyMs.p50).toBe(900);
    expect(s.costUsd.total).toBeGreaterThan(0);
    expect(s.failureModes['syntax-error']).toBe(1);
    expect(s.byModel['openai/gpt-oss-20b']).toBe(2);
  });

  it('computes valid Wilson 95% confidence intervals', () => {
    const ci = wilson95CI(14, 16);
    expect(ci.center).toBeCloseTo(0.875, 3);
    expect(ci.low).toBeGreaterThan(0.6);
    expect(ci.high).toBeLessThan(1.0);
  });
});
