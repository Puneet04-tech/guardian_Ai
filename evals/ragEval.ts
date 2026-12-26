import { evaluateRetrieval, RAG_EVAL_CASES, SecurityRagIndex } from '../engine/rag.ts';
import { wilson95CI } from '../server/telemetry.ts';

const index = new SecurityRagIndex();
const metrics = evaluateRetrieval(index, RAG_EVAL_CASES);
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

const r1Hits = Math.round(metrics.recallAt1 * metrics.cases);
const r3Hits = Math.round(metrics.recallAt3 * metrics.cases);
const r1CI = wilson95CI(r1Hits, metrics.cases);
const r3CI = wilson95CI(r3Hits, metrics.cases);

if (process.argv.includes('--json')) {
  console.log(
    JSON.stringify({ indexedDocs: index.size, ...metrics, r1CI95: r1CI, r3CI95: r3CI }, null, 2)
  );
} else {
  console.log('\n=== GuardianAI RAG Retrieval Benchmark (TF-IDF + Cosine) ===');
  console.log(`Indexed rules/checks: ${index.size}`);
  console.log(`Evaluation queries:   ${metrics.cases}`);
  console.log(
    `Recall@1:             ${r1Hits}/${metrics.cases} (${pct(metrics.recallAt1)})  [95% CI: ${pct(r1CI.low)}–${pct(r1CI.high)}]`
  );
  console.log(
    `Recall@3:             ${r3Hits}/${metrics.cases} (${pct(metrics.recallAt3)})  [95% CI: ${pct(r3CI.low)}–${pct(r3CI.high)}]`
  );
  console.log(`MRR:                  ${metrics.mrr.toFixed(3)}`);
  console.log('');
}
