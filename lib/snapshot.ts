import type { AnalysisResult } from '../types';
import { collectFindings, countBySeverity, type Finding, type Severity } from './report';

/* ============================================================
   Baseline snapshots
   Every completed analysis is kept in this browser (localStorage)
   so a later run can be compared with the previous one:
   new findings, fixed findings and the posture delta.
   No server, no account, nothing leaves the machine.
   ============================================================ */

export interface Snapshot {
  id: string;
  repo: string;
  savedAt: string;
  healthScore: number;
  posture: number;
  total: number;
  counts: Record<Severity, number>;
  keys: string[];
  findings: { key: string; severity: Severity; source: string; title: string; file: string; line?: number }[];
}

export interface BaselineDelta {
  previous: Snapshot;
  newFindings: Snapshot['findings'];
  fixedCount: number;
  persistingCount: number;
  scoreDelta: number;
  postureDelta: number;
}

const STORAGE_KEY = 'guardianai.snapshots.v1';
const MAX_TOTAL = 40;
const MAX_PER_REPO = 10;

const readAll = (): Snapshot[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Snapshot[]) : [];
  } catch {
    return [];
  }
};

const writeAll = (snapshots: Snapshot[]) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshots.slice(-MAX_TOTAL)));
  } catch {
    /* storage full or blocked — history is best effort */
  }
};

export const repoKey = (result: AnalysisResult, fallback = '') =>
  (result.repoName || fallback).replace(/^https?:\/\/github\.com\//i, '').toLowerCase();

export const snapshotFromResult = (result: AnalysisResult, fallbackRepo = ''): Snapshot => {
  const findings = collectFindings(result);
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    repo: repoKey(result, fallbackRepo),
    savedAt: new Date().toISOString(),
    healthScore: Number(result.healthScore) || 0,
    posture: Number(result.securityPosture?.overallScore) || 0,
    total: findings.length,
    counts: countBySeverity(findings),
    keys: findings.map((f) => f.key),
    findings: findings.map((f: Finding) => ({
      key: f.key,
      severity: f.severity,
      source: f.source,
      title: f.title,
      file: f.file,
      line: f.line,
    })),
  };
};

export const loadSnapshots = (repo?: string): Snapshot[] => {
  const all = readAll();
  if (!repo) return all;
  const key = repo.replace(/^https?:\/\/github\.com\//i, '').toLowerCase();
  return all.filter((s) => s.repo === key);
};

/** Saved before adding the current run, so the comparison is honest. */
export const compareToBaseline = (result: AnalysisResult, fallbackRepo = ''): BaselineDelta | null => {
  const repo = repoKey(result, fallbackRepo);
  const history = loadSnapshots(repo);
  const previous = history[history.length - 1];
  if (!previous) return null;

  const current = snapshotFromResult(result, fallbackRepo);
  const previousKeys = new Set(previous.keys);
  const currentKeys = new Set(current.keys);

  return {
    previous,
    newFindings: current.findings.filter((f) => !previousKeys.has(f.key)),
    fixedCount: previous.keys.filter((key) => !currentKeys.has(key)).length,
    persistingCount: current.keys.filter((key) => previousKeys.has(key)).length,
    scoreDelta: current.healthScore - previous.healthScore,
    postureDelta: current.posture - previous.posture,
  };
};

export const saveSnapshot = (result: AnalysisResult, fallbackRepo = ''): Snapshot | null => {
  if (!result) return null;
  const snapshot = snapshotFromResult(result, fallbackRepo);
  const all = readAll();
  const sameRepo = all.filter((s) => s.repo === snapshot.repo);
  const others = all.filter((s) => s.repo !== snapshot.repo);
  writeAll([...others, ...sameRepo.slice(-(MAX_PER_REPO - 1)), snapshot]);
  return snapshot;
};

export const clearSnapshots = () => {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* nothing to clear */
  }
};
