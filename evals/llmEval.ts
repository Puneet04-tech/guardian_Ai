import fs from 'fs';
import path from 'path';
import { scanFiles } from '../engine/scan.ts';
import { analyzeTaintWithAst } from '../engine/astTaint.ts';
import type { Pack } from '../engine/rules.ts';
import { configuredProvider, generateText } from '../server/llm.ts';
import { runRepairLoop } from '../server/autofixLoop.ts';
import { EVAL_DATASET } from './dataset.ts';

/**
 * Live LLM-in-the-loop self-repair benchmark (`npm run eval:llm`).
 *
 * Compares single-shot generation (`pass@1`) against bounded closed-loop
 * self-repair with structured verifier feedback (`pass@k`, default k=3):
 *  - Schema-valid JSON rate (Zod `PatchArraySchema`)
 *  - pass@1 vs pass@k verified fix rate & lift
 *  - Mean latency, attempts/case, and rough token estimate per case
 *
 * Usage:
 *   npm run eval:llm
 *   npm run eval:llm -- --limit 8 --max-attempts 3
 *   npm run eval:llm -- --json
 */

const ALL_PACKS: Pack[] = ['injection', 'secrets', 'crypto', 'config'];

function loadLocalEnv() {
  for (const file of ['.env.local', '.env']) {
    const full = path.join(process.cwd(), file);
    if (!fs.existsSync(full)) continue;
    for (let line of fs.readFileSync(full, 'utf8').split(/\r?\n/)) {
      line = line.trim();
      if (!line || line.startsWith('#')) continue;
      const idx = line.indexOf('=');
      if (idx === -1) continue;
      const key = line.slice(0, idx).trim();
      let val = line.slice(idx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = val;
    }
    break;
  }
}

const argValue = (flag: string): string | undefined => {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
};

const pct = (n: number, d: number) => (d === 0 ? '0.0%' : `${((n / d) * 100).toFixed(1)}%`);

async function main() {
  loadLocalEnv();
  const provider = configuredProvider();
  if (!provider) {
    console.log(
      '[eval:llm] No LLM provider configured (set GROQ_API_KEY, GEMINI_API_KEY, or Vertex ADC). Skipping live benchmark.'
    );
    return;
  }

  const limit = Number(argValue('--limit') || '8');
  const maxAttempts = Math.max(1, Math.min(Number(argValue('--max-attempts') || '3'), 5));
  const asJson = process.argv.includes('--json');
  const cases = EVAL_DATASET.filter((c) => c.vulnerable).slice(0, Math.max(1, limit));

  const results = [];
  let modelName = '';

  for (const item of cases) {
    const scan = scanFiles(
      [{ id: item.id, name: item.fileName, content: item.code }],
      ALL_PACKS,
      { taintAnalyzer: analyzeTaintWithAst }
    );

    const loop = await runRepairLoop({
      fileName: item.fileName,
      originalCode: item.code,
      findings: scan.findings.map((f) => ({
        ruleId: f.ruleId,
        line: f.line,
        cwe: f.cwe,
        remediation: f.remediation,
      })),
      maxAttempts,
      packs: ALL_PACKS,
      generate: async ({ systemPrompt, userPrompt }) => {
        const res = await generateText({
          systemPrompt,
          userPrompt,
          jsonMode: true,
          temperature: 0.1,
          maxOutputTokens: 2048,
        });
        modelName = res.model;
        return { text: res.text, model: res.model };
      },
    });

    const totalLatencyMs = loop.trace.reduce((s, t) => s + t.latencyMs, 0);
    const inputTokensEst = Math.ceil(loop.trace.reduce((s, t) => s + t.inputChars, 0) / 4);
    const outputTokensEst = Math.ceil(loop.trace.reduce((s, t) => s + t.outputChars, 0) / 4);
    const firstSchemaValid = Boolean(loop.trace[0]?.schemaValid);

    results.push({
      id: item.id,
      category: item.category,
      firstSchemaValid,
      passAt1: loop.passedAtAttempt === 1,
      passAtK: loop.passed,
      attemptsUsed: loop.attemptsUsed,
      passedAtAttempt: loop.passedAtAttempt,
      totalLatencyMs,
      inputTokensEst,
      outputTokensEst,
      finalReason: loop.finalReason,
    });
  }

  const total = results.length;
  const schemaCount = results.filter((r) => r.firstSchemaValid).length;
  const pass1Count = results.filter((r) => r.passAt1).length;
  const passKCount = results.filter((r) => r.passAtK).length;
  const repairedCount = passKCount - pass1Count;
  const meanAttempts = results.reduce((s, r) => s + r.attemptsUsed, 0) / total;
  const meanLatencyMs = Math.round(results.reduce((s, r) => s + r.totalLatencyMs, 0) / total);
  const meanInTok = Math.round(results.reduce((s, r) => s + r.inputTokensEst, 0) / total);
  const meanOutTok = Math.round(results.reduce((s, r) => s + r.outputTokensEst, 0) / total);

  const summary = {
    provider,
    model: modelName,
    maxAttempts,
    casesTested: total,
    schemaValidRate: schemaCount / total,
    passAt1: pass1Count / total,
    passAtK: passKCount / total,
    selfRepairedCases: repairedCount,
    meanAttempts: Number(meanAttempts.toFixed(2)),
    meanLatencyMs,
    meanInputTokensEst: meanInTok,
    meanOutputTokensEst: meanOutTok,
    results,
  };

  if (asJson) {
    console.log(JSON.stringify(summary, null, 2));
    return;
  }

  console.log(`\n=== GuardianAI Live Self-Repair Benchmark (pass@1 vs pass@${maxAttempts}) ===`);
  console.log(`Provider:           ${provider} (${modelName || 'unknown'})`);
  console.log(`Cases tested:       ${total}`);
  console.log(`Schema-valid @1:    ${schemaCount}/${total} (${pct(schemaCount, total)})`);
  console.log(`Verified pass@1:    ${pass1Count}/${total} (${pct(pass1Count, total)})`);
  console.log(`Verified pass@${maxAttempts}:    ${passKCount}/${total} (${pct(passKCount, total)})  [+${repairedCount} self-repaired]`);
  console.log(`Mean attempts:      ${meanAttempts.toFixed(2)} / case`);
  console.log(`Mean total latency: ${meanLatencyMs} ms/case`);
  console.log(`Est. tokens/case:   ${meanInTok} in / ${meanOutTok} out`);
  console.log('');
  for (const r of results) {
    const tag = r.passAtK ? `PASS@${r.passedAtAttempt}` : 'FAIL  ';
    console.log(
      `  [${tag}] ${r.id.padEnd(22)} ${String(r.totalLatencyMs).padStart(5)}ms  in~${r.inputTokensEst} out~${r.outputTokensEst}${
        r.finalReason ? `  (${r.finalReason.split('\n')[0]})` : ''
      }`
    );
  }
  console.log('');
}

main();
