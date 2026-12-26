import { evaluateRetrieval, RAG_EVAL_CASES, SecurityRagIndex } from '../engine/rag.ts';

const index = new SecurityRagIndex();
const metrics = evaluateRetrieval(index, RAG_EVAL_CASES);
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ indexedDocs: index.size, ...metrics }, null, 2));
} else {
  console.log('\n=== GuardianAI RAG Retrieval Benchmark (TF-IDF + Cosine) ===');
  console.log(`Indexed rules/checks: ${index.size}`);
  console.log(`Evaluation queries:   ${metrics.cases}`);
  console.log(`Recall@1:             ${pct(metrics.recallAt1)}`);
  console.log(`Recall@3:             ${pct(metrics.recallAt3)}`);
  console.log(`MRR:                  ${metrics.mrr.toFixed(3)}`);
  console.log('');
}
