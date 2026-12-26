import { describe, expect, it } from 'vitest';
import { evaluateRetrieval, RAG_EVAL_CASES, SecurityRagIndex } from '../engine/rag.ts';

describe('engine/rag', () => {
  const index = new SecurityRagIndex();

  it('indexes all built-in security rules and file checks', () => {
    expect(index.size).toBeGreaterThanOrEqual(40);
  });

  it('retrieves relevant CWE remediation rules with strong Recall@3 and MRR', () => {
    const metrics = evaluateRetrieval(index, RAG_EVAL_CASES);
    expect(metrics.recallAt3).toBeGreaterThanOrEqual(0.9);
    expect(metrics.mrr).toBeGreaterThanOrEqual(0.8);
  });

  it('formats token-budgeted context strings with similarity scores', () => {
    const ctx = index.formatContext('SQL injection query template string', 3, 600);
    expect(ctx).toContain('sql-template');
    expect(ctx).toContain('CWE-89');
    expect(ctx.length).toBeLessThanOrEqual(600);
  });
});
