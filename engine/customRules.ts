import type { Severity } from '../lib/report';

/**
 * User-written rules. They live in this browser and run beside the built-in
 * packs. A rule is a regular expression with a severity and a fix note, which
 * is enough for project-specific checks (internal headers, banned imports,
 * your own secret prefixes).
 */

export interface CustomRule {
  id: string;
  title: string;
  pattern: string;
  flags: string;
  severity: Severity;
  cwe: string;
  remediation: string;
  enabled: boolean;
  createdAt: string;
}

const STORAGE_KEY = 'guardianai.customRules.v1';
const MAX_PATTERN = 300;
const ALLOWED_FLAGS = /^[imsu]*$/;

const read = (): CustomRule[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as CustomRule[]) : [];
  } catch {
    return [];
  }
};

const write = (rules: CustomRule[]) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rules));
  } catch {
    /* storage is best effort */
  }
};

export const loadCustomRules = (): CustomRule[] => read();

export const compileRule = (rule: Pick<CustomRule, 'pattern' | 'flags'>): { regex?: RegExp; error?: string } => {
  const pattern = (rule.pattern || '').trim();
  if (!pattern) return { error: 'A pattern is required.' };
  if (pattern.length > MAX_PATTERN) return { error: `Keep the pattern under ${MAX_PATTERN} characters.` };
  const flags = (rule.flags || '').trim();
  if (!ALLOWED_FLAGS.test(flags)) return { error: 'Flags can only be i, m, s and u.' };
  try {
    return { regex: new RegExp(pattern, `${flags}g`) };
  } catch (err: any) {
    return { error: err?.message || 'The pattern is not a valid regular expression.' };
  }
};

export const validateCustomRule = (rule: Partial<CustomRule>): string | null => {
  if (!(rule.title || '').trim()) return 'Add a title.';
  const compiled = compileRule({ pattern: rule.pattern || '', flags: rule.flags || '' });
  return compiled.error || null;
};

export const saveCustomRule = (input: Omit<CustomRule, 'id' | 'createdAt' | 'enabled'> & { id?: string }) => {
  const invalid = validateCustomRule(input);
  if (invalid) return { ok: false as const, error: invalid };

  const rules = read();
  const rule: CustomRule = {
    id: input.id || `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: input.title.trim(),
    pattern: input.pattern.trim(),
    flags: (input.flags || '').trim(),
    severity: input.severity,
    cwe: (input.cwe || '').trim(),
    remediation: (input.remediation || '').trim(),
    enabled: true,
    createdAt: new Date().toISOString(),
  };

  const index = rules.findIndex((existing) => existing.id === rule.id);
  if (index >= 0) rules[index] = { ...rules[index], ...rule };
  else rules.push(rule);
  write(rules);
  return { ok: true as const, rule };
};

export const deleteCustomRule = (id: string) => {
  write(read().filter((rule) => rule.id !== id));
};

export const setCustomRuleEnabled = (id: string, enabled: boolean) => {
  write(read().map((rule) => (rule.id === id ? { ...rule, enabled } : rule)));
};

/** Run one rule over text without saving it. */
export const testCustomRule = (rule: Pick<CustomRule, 'pattern' | 'flags'>, content: string) => {
  const compiled = compileRule(rule);
  if (!compiled.regex || !compiled.regex) return { error: compiled.error, matches: 0, lines: [] as number[] };

  const regex = compiled.regex;
  const lines: number[] = [];
  let matches = 0;
  content.split(/\r?\n/).forEach((line, index) => {
    regex.lastIndex = 0;
    let match = regex.exec(line);
    while (match) {
      matches += 1;
      if (lines.length === 0 || lines[lines.length - 1] !== index + 1) lines.push(index + 1);
      if (match[0] === '') break;
      match = regex.exec(line);
    }
  });
  return { matches, lines, error: undefined };
};
