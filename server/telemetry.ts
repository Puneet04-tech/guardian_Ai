/**
 * Lightweight LLM observability & tracing collector.
 *
 * Tracks latency percentiles (p50/p95/p99), token usage, estimated USD cost per
 * call/scan, provider/model distribution, and failure-mode counts. Works in
 * memory for tests/evals without external APM dependencies.
 */

export interface LlmTraceEvent {
  timestamp: string;
  provider: string;
  model: string;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  status: 'ok' | 'error' | 'rejected';
  errorCode?: string;
  attempt?: number;
}

export interface TelemetrySummary {
  totalCalls: number;
  okCalls: number;
  failedCalls: number;
  rejectedCalls: number;
  latencyMs: { mean: number; p50: number; p95: number; p99: number };
  tokens: { totalInput: number; totalOutput: number; meanInput: number; meanOutput: number };
  costUsd: { total: number; meanPerCall: number };
  byModel: Record<string, number>;
  failureModes: Record<string, number>;
}

/** Rough public per-1M-token blended estimates for budgeting (USD). */
const MODEL_PRICING_PER_M: Record<string, { in: number; out: number }> = {
  'openai/gpt-oss-120b': { in: 0.15, out: 0.6 },
  'openai/gpt-oss-20b': { in: 0.1, out: 0.5 },
  'qwen/qwen3.8-27b': { in: 0.12, out: 0.4 },
  'gemini-2.5-flash': { in: 0.3, out: 2.5 },
};

const DEFAULT_PRICE = { in: 0.15, out: 0.6 };

export const estimateCostUsd = (
  model: string,
  inputTokens: number,
  outputTokens: number
): number => {
  const price = MODEL_PRICING_PER_M[model] ?? DEFAULT_PRICE;
  return (inputTokens * price.in + outputTokens * price.out) / 1_000_000;
};

export const percentile = (values: number[], p: number): number => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
};

/**
 * Wilson score 95% confidence interval for a binomial proportion (e.g. pass@1).
 * Preferred over naive normal approximation for small-to-medium eval sets.
 */
export const wilson95CI = (
  successes: number,
  total: number
): { low: number; high: number; center: number } => {
  if (total === 0) return { low: 0, high: 0, center: 0 };
  const z = 1.95996;
  const phat = successes / total;
  const z2 = z * z;
  const denom = 1 + z2 / total;
  const center = (phat + z2 / (2 * total)) / denom;
  const margin = (z * Math.sqrt((phat * (1 - phat) + z2 / (4 * total)) / total)) / denom;
  return {
    low: Math.max(0, center - margin),
    high: Math.min(1, center + margin),
    center: phat,
  };
};

export class TelemetryCollector {
  private events: LlmTraceEvent[] = [];

  record(event: Omit<LlmTraceEvent, 'timestamp' | 'estimatedCostUsd'>): LlmTraceEvent {
    const full: LlmTraceEvent = {
      ...event,
      timestamp: new Date().toISOString(),
      estimatedCostUsd: estimateCostUsd(event.model, event.inputTokens, event.outputTokens),
    };
    this.events.push(full);
    return full;
  }

  all(): LlmTraceEvent[] {
    return [...this.events];
  }

  summarize(): TelemetrySummary {
    const total = this.events.length;
    const latencies = this.events.map((e) => e.latencyMs);
    const totalIn = this.events.reduce((s, e) => s + e.inputTokens, 0);
    const totalOut = this.events.reduce((s, e) => s + e.outputTokens, 0);
    const totalCost = this.events.reduce((s, e) => s + e.estimatedCostUsd, 0);

    const byModel: Record<string, number> = {};
    const failureModes: Record<string, number> = {};

    for (const e of this.events) {
      byModel[e.model] = (byModel[e.model] ?? 0) + 1;
      if (e.status !== 'ok') {
        const key = e.errorCode || e.status;
        failureModes[key] = (failureModes[key] ?? 0) + 1;
      }
    }

    return {
      totalCalls: total,
      okCalls: this.events.filter((e) => e.status === 'ok').length,
      failedCalls: this.events.filter((e) => e.status === 'error').length,
      rejectedCalls: this.events.filter((e) => e.status === 'rejected').length,
      latencyMs: {
        mean: total ? Math.round(latencies.reduce((s, v) => s + v, 0) / total) : 0,
        p50: Math.round(percentile(latencies, 50)),
        p95: Math.round(percentile(latencies, 95)),
        p99: Math.round(percentile(latencies, 99)),
      },
      tokens: {
        totalInput: totalIn,
        totalOutput: totalOut,
        meanInput: total ? Math.round(totalIn / total) : 0,
        meanOutput: total ? Math.round(totalOut / total) : 0,
      },
      costUsd: {
        total: Number(totalCost.toFixed(6)),
        meanPerCall: total ? Number((totalCost / total).toFixed(6)) : 0,
      },
      byModel,
      failureModes,
    };
  }
}
