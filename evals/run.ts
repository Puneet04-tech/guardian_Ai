import { scanFiles } from '../engine/scan.ts';
import { analyzeTaintWithAst } from '../engine/astTaint.ts';
import type { Pack } from '../engine/rules.ts';
import { verifyPatch } from '../server/patchGuard.ts';
import { EVAL_DATASET, type EvalCategory } from './dataset.ts';

const ALL_PACKS: Pack[] = ['injection', 'secrets', 'crypto', 'config'];

export interface CategoryMetrics {
  category: EvalCategory;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  precision: number;
  recall: number;
  f1: number;
}

export interface EvalSummary {
  totalCases: number;
  vulnerableCases: number;
  cleanCases: number;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  precision: number;
  recall: number;
  f1: number;
  falsePositiveRate: number;
  meanLatencyMs: number;
  patchVerificationPassed: number;
  patchVerificationTotal: number;
  patchVerificationRate: number;
  byCategory: CategoryMetrics[];
  misses: Array<{ id: string; kind: 'FN' | 'FP'; detail: string }>;
  failedPatches: Array<{ id: string; reason: string }>;
}

const ratio = (num: number, den: number) => (den === 0 ? 0 : num / den);
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

export const runEvaluation = (): EvalSummary => {
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  let totalLatency = 0;
  let patchPassed = 0;
  let patchTotal = 0;

  const catMap = new Map<EvalCategory, { tp: number; fp: number; tn: number; fn: number }>();
  const misses: EvalSummary['misses'] = [];
  const failedPatches: EvalSummary['failedPatches'] = [];

  for (const item of EVAL_DATASET) {
    const bucket = catMap.get(item.category) ?? { tp: 0, fp: 0, tn: 0, fn: 0 };
    const t0 = performance.now();
    const report = scanFiles(
      [{ id: item.id, name: item.fileName, content: item.code }],
      ALL_PACKS,
      { taintAnalyzer: analyzeTaintWithAst }
    );
    totalLatency += performance.now() - t0;

    const detectedIds = report.findings.map((f) => f.ruleId);
    const flagged = item.vulnerable
      ? item.expectedRuleIds && item.expectedRuleIds.length > 0
        ? item.expectedRuleIds.some((id) => detectedIds.includes(id))
        : detectedIds.length > 0
      : detectedIds.length > 0;

    if (item.vulnerable && flagged) {
      tp += 1;
      bucket.tp += 1;
    } else if (item.vulnerable && !flagged) {
      fn += 1;
      bucket.fn += 1;
      misses.push({
        id: item.id,
        kind: 'FN',
        detail: `expected ${item.expectedRuleIds?.join(',') ?? 'any'}, got [${detectedIds.join(',')}]`,
      });
    } else if (!item.vulnerable && flagged) {
      fp += 1;
      bucket.fp += 1;
      misses.push({
        id: item.id,
        kind: 'FP',
        detail: `unexpectedly flagged [${detectedIds.join(',')}]`,
      });
    } else {
      tn += 1;
      bucket.tn += 1;
    }

    catMap.set(item.category, bucket);

    if (item.vulnerable && item.fixedCode) {
      patchTotal += 1;
      const check = verifyPatch(item.fileName, item.code, item.fixedCode, ALL_PACKS);
      if (check.passed) {
        patchPassed += 1;
      } else {
        failedPatches.push({ id: item.id, reason: check.reason ?? 'unknown' });
      }
    }
  }

  const precision = ratio(tp, tp + fp);
  const recall = ratio(tp, tp + fn);
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
  const falsePositiveRate = ratio(fp, fp + tn);

  const byCategory: CategoryMetrics[] = [...catMap.entries()].map(([category, b]) => {
    const p = ratio(b.tp, b.tp + b.fp);
    const r = ratio(b.tp, b.tp + b.fn);
    return {
      category,
      ...b,
      precision: p,
      recall: r,
      f1: p + r === 0 ? 0 : (2 * p * r) / (p + r),
    };
  });

  return {
    totalCases: EVAL_DATASET.length,
    vulnerableCases: EVAL_DATASET.filter((c) => c.vulnerable).length,
    cleanCases: EVAL_DATASET.filter((c) => !c.vulnerable).length,
    tp,
    fp,
    tn,
    fn,
    precision,
    recall,
    f1,
    falsePositiveRate,
    meanLatencyMs: ratio(totalLatency, EVAL_DATASET.length),
    patchVerificationPassed: patchPassed,
    patchVerificationTotal: patchTotal,
    patchVerificationRate: ratio(patchPassed, patchTotal),
    byCategory,
    misses,
    failedPatches,
  };
};

// CLI entrypoint
const isMain =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.replace(/\\/g, '/').endsWith('evals/run.ts');

if (isMain) {
  const summary = runEvaluation();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log('\n=== GuardianAI Security Evaluation Benchmark ===');
    console.log(
      `Dataset: ${summary.totalCases} cases (${summary.vulnerableCases} vulnerable, ${summary.cleanCases} clean controls)`
    );
    console.log(
      `TP=${summary.tp}  FP=${summary.fp}  TN=${summary.tn}  FN=${summary.fn}`
    );
    console.log(`Precision:            ${pct(summary.precision)}`);
    console.log(`Recall:               ${pct(summary.recall)}`);
    console.log(`F1 Score:             ${pct(summary.f1)}`);
    console.log(`False Positive Rate:  ${pct(summary.falsePositiveRate)}`);
    console.log(`Mean Scan Latency:    ${summary.meanLatencyMs.toFixed(2)} ms/file`);
    console.log(
      `Patch Verification:   ${summary.patchVerificationPassed}/${summary.patchVerificationTotal} (${pct(summary.patchVerificationRate)})`
    );
    console.log('\nPer-Category Breakdown:');
    for (const c of summary.byCategory) {
      console.log(
        `  ${c.category.padEnd(11)} P=${pct(c.precision).padStart(6)}  R=${pct(c.recall).padStart(6)}  F1=${pct(c.f1).padStart(6)}  (TP=${c.tp} FP=${c.fp} TN=${c.tn} FN=${c.fn})`
      );
    }
    if (summary.misses.length > 0) {
      console.log('\nMisses:');
      for (const m of summary.misses) {
        console.log(`  [${m.kind}] ${m.id}: ${m.detail}`);
      }
    }
    if (summary.failedPatches.length > 0) {
      console.log('\nFailed Patch Verifications:');
      for (const p of summary.failedPatches) {
        console.log(`  [FAIL] ${p.id}: ${p.reason}`);
      }
    }
    console.log('');
  }
}
