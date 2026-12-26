import { z } from 'zod';
import { checkSyntaxDiagnostics, type SyntaxDiagnostic } from '../engine/astTaint.ts';
import { scanFiles, type LocalFinding } from '../engine/scan.ts';
import type { Pack } from '../engine/rules.ts';

/**
 * Guards and closed-loop verification for model-proposed patches.
 *
 * The model returns JSON, and that JSON is used to overwrite files in a real
 * repository. Every proposed edit goes through three layers:
 *  1. Strict Zod schema validation (`parsePatchResponse`),
 *  2. Path, allowlist, duplicate, and shrink safety guards (`guardEdits`),
 *  3. Closed-loop static verification (`verifyPatch` / `verifyEdits`):
 *     - TypeScript AST parser check for syntax errors,
 *     - Re-scan before vs after to confirm findings were resolved and no new
 *       CRITICAL/HIGH vulnerabilities were introduced.
 */

export const ProposedEditSchema = z
  .object({
    path: z.string().trim().min(1, 'path is required').max(400),
    updatedContent: z.string().min(1).optional(),
    content: z.string().min(1).optional(),
    summary: z.string().max(1000).optional(),
  })
  .refine((v) => Boolean(v.updatedContent ?? v.content), {
    message: 'updatedContent (or content) must be a non-empty string',
  })
  .transform((v) => ({
    path: v.path,
    updatedContent: (v.updatedContent ?? v.content ?? '') as string,
    summary: v.summary ?? '',
  }));

export const PatchArraySchema = z.array(ProposedEditSchema);

export interface ProposedEdit {
  path: string;
  updatedContent: string;
  summary?: string;
}

export interface RejectedEdit {
  path: string;
  reason: string;
}

export interface GuardResult {
  accepted: ProposedEdit[];
  rejected: RejectedEdit[];
}

export interface PatchVerification {
  path: string;
  passed: boolean;
  syntaxErrors: SyntaxDiagnostic[];
  findingsBefore: number;
  findingsAfter: number;
  resolved: LocalFinding[];
  introduced: LocalFinding[];
  reason?: string;
}

export interface VerifiedGuardResult {
  verified: ProposedEdit[];
  rejected: RejectedEdit[];
  reports: PatchVerification[];
}

const DEFAULT_PACKS: Pack[] = ['injection', 'secrets', 'crypto', 'config'];
const MAX_EDITS = 8;
/** Below this ratio a rewrite is treated as partial and dropped. */
const MIN_SIZE_RATIO = 0.6;
/** Small files can be rewritten freely; only larger files get the ratio check. */
const SIZE_CHECK_MIN_CHARS = 400;

export const isSafeRepoPath = (path: string): boolean => {
  if (typeof path !== 'string') return false;
  const value = path.trim();
  if (!value || value.length > 400) return false;
  if (value.startsWith('/') || value.startsWith('\\') || /^[A-Za-z]:/.test(value)) return false;
  if (value.includes('..') || value.includes('\0')) return false;
  return true;
};

/** Strip markdown fences without slicing inside string values. */
const stripCodeFences = (text: string): string =>
  String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();

/** Strip markdown fences and keep the outer JSON array. */
export const extractJsonArray = (text: string): string => {
  const clean = stripCodeFences(text);
  const start = clean.indexOf('[');
  const end = clean.lastIndexOf(']');
  if (start !== -1 && end > start) return clean.substring(start, end + 1);
  return clean;
};

/**
 * Normalizes valid JSON shapes produced by providers using `json_object` mode:
 *  - `[ { path, updatedContent } ]` (preferred)
 *  - `{ path, updatedContent }` (single edit object)
 *  - `{ patches: [...] }` / `{ edits: [...] }` / `{ fixes: [...] }` (wrapped array)
 */
const normalizePatchPayload = (parsed: unknown): unknown => {
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (typeof obj.path === 'string' && (typeof obj.updatedContent === 'string' || typeof obj.content === 'string')) {
      return [obj];
    }
    for (const key of ['patches', 'edits', 'fixes', 'results', 'files']) {
      if (Array.isArray(obj[key])) return obj[key];
    }
  }
  return parsed;
};

/**
 * Parse and strictly validate a model answer into edits using Zod.
 * Attempts direct JSON.parse first so `json_object` responses containing `[...]`
 * inside code strings are never corrupted by bracket slicing.
 */
export const parsePatchResponse = (text: string): ProposedEdit[] => {
  const stripped = stripCodeFences(text);
  let parsed: unknown;

  try {
    parsed = JSON.parse(stripped);
  } catch {
    const clean = extractJsonArray(stripped);
    try {
      parsed = JSON.parse(clean);
    } catch (err: any) {
      if (clean.startsWith('[') && !clean.endsWith(']')) {
        const lastObjEnd = clean.lastIndexOf('}');
        if (lastObjEnd !== -1) {
          const rescued = `${clean.substring(0, lastObjEnd + 1)}]`;
          parsed = JSON.parse(rescued);
        } else {
          throw new Error(`Failed to parse the model answer: ${err.message}`);
        }
      } else {
        throw new Error(`Failed to parse the model answer: ${err.message}`);
      }
    }
  }

  const normalized = normalizePatchPayload(parsed);
  const result = PatchArraySchema.safeParse(normalized);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new Error(`Invalid patch schema: ${issue?.path.join('.') || 'root'} ${issue?.message || 'validation failed'}`);
  }

  return result.data;
};

export const guardEdits = (
  edits: ProposedEdit[],
  originals: Map<string, string>
): GuardResult => {
  const accepted: ProposedEdit[] = [];
  const rejected: RejectedEdit[] = [];
  const seen = new Set<string>();

  for (const edit of edits) {
    const path = (edit.path || '').trim();

    if (!isSafeRepoPath(path)) {
      rejected.push({ path: edit.path || '(empty)', reason: 'unsafe path' });
      continue;
    }
    if (!originals.has(path)) {
      rejected.push({ path, reason: 'path was not read in this run' });
      continue;
    }
    if (seen.has(path)) {
      rejected.push({ path, reason: 'duplicate path' });
      continue;
    }
    if (accepted.length >= MAX_EDITS) {
      rejected.push({ path, reason: `over the ${MAX_EDITS} file limit` });
      continue;
    }

    const before = originals.get(path) ?? '';
    const after = edit.updatedContent || '';

    if (!after.trim()) {
      rejected.push({ path, reason: 'empty content' });
      continue;
    }
    if (after === before) {
      rejected.push({ path, reason: 'no change' });
      continue;
    }
    if (before.length > SIZE_CHECK_MIN_CHARS && after.length < before.length * MIN_SIZE_RATIO) {
      rejected.push({
        path,
        reason: `content shrank from ${before.length} to ${after.length} characters`,
      });
      continue;
    }

    seen.add(path);
    accepted.push({ path, updatedContent: after, summary: edit.summary });
  }

  return { accepted, rejected };
};

/**
 * Closed-loop static verification for a single edit:
 *  - parses patched JS/TS with the TypeScript compiler API to catch syntax breaks,
 *  - re-scans original vs patched code to verify findings dropped and no new
 *    CRITICAL/HIGH issues were introduced.
 */
export const verifyPatch = (
  path: string,
  beforeContent: string,
  afterContent: string,
  packs: Pack[] = DEFAULT_PACKS
): PatchVerification => {
  const syntaxErrors = checkSyntaxDiagnostics(path, afterContent);

  const beforeReport = scanFiles([{ id: path, name: path, content: beforeContent }], packs);
  const afterReport = scanFiles([{ id: path, name: path, content: afterContent }], packs);

  const beforeKeys = new Set(beforeReport.findings.map((f) => f.key));
  const afterKeys = new Set(afterReport.findings.map((f) => f.key));

  const resolved = beforeReport.findings.filter((f) => !afterKeys.has(f.key));
  const introduced = afterReport.findings.filter((f) => !beforeKeys.has(f.key));
  const severeIntroduced = introduced.filter((f) => f.severity === 'CRITICAL' || f.severity === 'HIGH');

  if (syntaxErrors.length > 0) {
    return {
      path,
      passed: false,
      syntaxErrors,
      findingsBefore: beforeReport.findings.length,
      findingsAfter: afterReport.findings.length,
      resolved,
      introduced,
      reason: `syntax error at line ${syntaxErrors[0].line}: ${syntaxErrors[0].message}`,
    };
  }

  if (severeIntroduced.length > 0) {
    return {
      path,
      passed: false,
      syntaxErrors,
      findingsBefore: beforeReport.findings.length,
      findingsAfter: afterReport.findings.length,
      resolved,
      introduced,
      reason: `introduced ${severeIntroduced.length} new ${severeIntroduced[0].severity} finding(s) (${severeIntroduced[0].ruleId})`,
    };
  }

  if (beforeReport.findings.length > 0 && afterReport.findings.length >= beforeReport.findings.length) {
    return {
      path,
      passed: false,
      syntaxErrors,
      findingsBefore: beforeReport.findings.length,
      findingsAfter: afterReport.findings.length,
      resolved,
      introduced,
      reason: `finding count did not decrease (${beforeReport.findings.length} -> ${afterReport.findings.length})`,
    };
  }

  return {
    path,
    passed: true,
    syntaxErrors,
    findingsBefore: beforeReport.findings.length,
    findingsAfter: afterReport.findings.length,
    resolved,
    introduced,
  };
};

/** Run both structural safety guards and closed-loop static verification. */
export const verifyEdits = (
  edits: ProposedEdit[],
  originals: Map<string, string>,
  packs: Pack[] = DEFAULT_PACKS
): VerifiedGuardResult => {
  const guarded = guardEdits(edits, originals);
  const verified: ProposedEdit[] = [];
  const rejected: RejectedEdit[] = [...guarded.rejected];
  const reports: PatchVerification[] = [];

  for (const edit of guarded.accepted) {
    const before = originals.get(edit.path) ?? '';
    const check = verifyPatch(edit.path, before, edit.updatedContent, packs);
    reports.push(check);
    if (check.passed) {
      verified.push(edit);
    } else {
      rejected.push({ path: edit.path, reason: `verification failed: ${check.reason}` });
    }
  }

  return { verified, rejected, reports };
};
