import type { LocalFinding } from './scan';

/**
 * Accepted risk.
 *
 * A finding that a team has reviewed can be hidden from the score, with a
 * reason and a timestamp. The key ignores line numbers, so the suppression
 * survives edits above the line. Suppressed items stay visible in their own
 * list, and restore in one click.
 */

export interface Suppression {
  key: string;
  ruleId: string;
  title: string;
  file: string;
  line: number;
  reason: string;
  at: string;
}

const STORAGE_KEY = 'guardianai.suppressions.v1';

const read = (): Suppression[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as Suppression[]) : [];
  } catch {
    return [];
  }
};

const write = (items: Suppression[]) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    /* storage is best effort */
  }
};

export const loadSuppressions = (): Suppression[] => read();

export const suppressFinding = (finding: LocalFinding, reason: string): Suppression => {
  const entry: Suppression = {
    key: finding.key,
    ruleId: finding.ruleId,
    title: finding.title,
    file: finding.file,
    line: finding.line,
    reason: reason.trim() || 'Accepted in the workbench.',
    at: new Date().toISOString(),
  };
  write([...read().filter((item) => item.key !== entry.key), entry]);
  return entry;
};

export const restoreSuppression = (key: string) => {
  write(read().filter((item) => item.key !== key));
};

export const clearSuppressions = () => write([]);
