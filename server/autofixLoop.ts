import type { Pack } from '../engine/rules.ts';
import type { LocalFinding } from '../engine/scan.ts';
import {
  parsePatchResponse,
  verifyEdits,
  type PatchVerification,
  type ProposedEdit,
} from './patchGuard.ts';

/**
 * Closed-loop self-repair agent (`autofixLoop`).
 *
 * Instead of stopping after one LLM attempt (pass@1), failures from the
 * Zod schema check, TypeScript AST syntax checker, or scanner re-run are
 * formatted as structured feedback and sent back to the model for bounded
 * self-repair (up to `maxAttempts`).
 *
 * The generator function is injected so the loop is 100% unit-testable
 * offline and provider-agnostic in production / evals.
 */

export interface RepairAttemptTrace {
  attempt: number;
  latencyMs: number;
  inputChars: number;
  outputChars: number;
  schemaValid: boolean;
  passed: boolean;
  feedback?: string;
  model?: string;
  verification?: PatchVerification;
}

export interface RepairLoopResult {
  passed: boolean;
  attemptsUsed: number;
  passedAtAttempt: number | null;
  edit: ProposedEdit | null;
  trace: RepairAttemptTrace[];
  finalReason?: string;
}

export interface RepairLoopOptions {
  fileName: string;
  originalCode: string;
  findings: Pick<LocalFinding, 'ruleId' | 'line' | 'cwe' | 'remediation'>[];
  maxAttempts?: number;
  packs?: Pack[];
  generate: (args: {
    systemPrompt: string;
    userPrompt: string;
    attempt: number;
  }) => Promise<{ text: string; model?: string }>;
}

const DEFAULT_PACKS: Pack[] = ['injection', 'secrets', 'crypto', 'config'];

export const REPAIR_SYSTEM_PROMPT = `You are a security engineer fixing a single file.
Return ONLY a valid JSON object or array containing the fixed file:
[{"path":"<exact fileName>","updatedContent":"<complete fixed file>","summary":"<short fix summary>"}]
Preserve all logic, exports, and valid TypeScript/JS syntax. Fix every reported vulnerability without introducing new ones.`;

export const formatVerificationFeedback = (
  report: PatchVerification | undefined,
  fallbackError: string
): string => {
  if (!report) return `Previous output failed parsing/validation: ${fallbackError}`;

  const lines: string[] = ['Previous patch failed automated verification:'];
  if (report.syntaxErrors.length > 0) {
    lines.push('Syntax errors (TypeScript parser):');
    for (const err of report.syntaxErrors.slice(0, 5)) {
      lines.push(`  - line ${err.line}, col ${err.column}: ${err.message}`);
    }
  }
  if (report.introduced.length > 0) {
    lines.push('Newly introduced findings:');
    for (const f of report.introduced.slice(0, 5)) {
      lines.push(`  - [${f.severity}] ${f.ruleId} at line ${f.line}: ${f.message}`);
    }
  }
  if (report.findingsAfter > 0 && report.findingsAfter >= report.findingsBefore) {
    lines.push(
      `Remaining finding count did not decrease (${report.findingsBefore} before -> ${report.findingsAfter} after).`
    );
  }
  if (report.reason) lines.push(`Summary: ${report.reason}`);
  lines.push('Return a corrected COMPLETE file that fixes all of the above cleanly.');
  return lines.join('\n');
};

export const runRepairLoop = async (options: RepairLoopOptions): Promise<RepairLoopResult> => {
  const maxAttempts = Math.max(1, Math.min(options.maxAttempts ?? 3, 5));
  const packs = options.packs ?? DEFAULT_PACKS;
  const originals = new Map([[options.fileName, options.originalCode]]);
  const trace: RepairAttemptTrace[] = [];

  let lastFeedback: string | undefined;
  let lastDraft: string | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const basePrompt = `FILE: ${options.fileName}\nFINDINGS:\n${JSON.stringify(
      options.findings,
      null,
      2
    )}\nORIGINAL CODE:\n${options.originalCode}`;

    const userPrompt =
      attempt === 1 || !lastFeedback
        ? basePrompt
        : `${basePrompt}\n\n--- VERIFIER FEEDBACK (Attempt ${attempt - 1}) ---\n${lastFeedback}${
            lastDraft ? `\n\nPREVIOUS REJECTED PATCH:\n${lastDraft}` : ''
          }`;

    const t0 = performance.now();
    let outputText = '';
    let model: string | undefined;
    let schemaValid = false;
    let verification: PatchVerification | undefined;

    try {
      const gen = await options.generate({
        systemPrompt: REPAIR_SYSTEM_PROMPT,
        userPrompt,
        attempt,
      });
      outputText = gen.text;
      model = gen.model;

      const parsed = parsePatchResponse(outputText);
      schemaValid = parsed.length > 0;
      const checked = verifyEdits(parsed, originals, packs);
      verification = checked.reports[0];

      if (checked.verified.length > 0) {
        trace.push({
          attempt,
          latencyMs: Math.round(performance.now() - t0),
          inputChars: REPAIR_SYSTEM_PROMPT.length + userPrompt.length,
          outputChars: outputText.length,
          schemaValid,
          passed: true,
          model,
          verification,
        });
        return {
          passed: true,
          attemptsUsed: attempt,
          passedAtAttempt: attempt,
          edit: checked.verified[0],
          trace,
        };
      }

      const reason = checked.rejected[0]?.reason ?? 'verification failed';
      lastFeedback = formatVerificationFeedback(verification, reason);
      lastDraft = parsed[0]?.updatedContent;
    } catch (err: any) {
      const reason = err?.message || String(err);
      lastFeedback = formatVerificationFeedback(undefined, reason);
      lastDraft = undefined;
    }

    trace.push({
      attempt,
      latencyMs: Math.round(performance.now() - t0),
      inputChars: REPAIR_SYSTEM_PROMPT.length + userPrompt.length,
      outputChars: outputText.length,
      schemaValid,
      passed: false,
      feedback: lastFeedback,
      model,
      verification,
    });
  }

  return {
    passed: false,
    attemptsUsed: maxAttempts,
    passedAtAttempt: null,
    edit: null,
    trace,
    finalReason: lastFeedback,
  };
};
