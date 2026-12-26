export type ThreatLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export function clampScore(value: number | undefined | null): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

/**
 * One source of truth for the threat level so the score, the critical count
 * and the label on every page agree with each other.
 */
export function deriveThreatLevel(score: number, criticalCount = 0, highCount = 0): ThreatLevel {
  const safeScore = clampScore(score);
  if (criticalCount > 0) return 'CRITICAL';
  if (safeScore < 60) return 'HIGH';
  if (safeScore < 85 || highCount > 0) return 'MEDIUM';
  return 'LOW';
}

/** Display label: MEDIUM reads as MODERATE, matching the score bands. */
export function threatLevelLabel(level: ThreatLevel | string | undefined): string {
  const key = String(level || '').toUpperCase();
  if (key === 'MEDIUM' || key === 'MODERATE') return 'MODERATE';
  if (key === 'CRITICAL' || key === 'HIGH' || key === 'LOW') return key;
  return 'LOW';
}

export function threatLevelTone(level: ThreatLevel | string | undefined): string {
  const key = String(level || '').toUpperCase();
  if (key === 'CRITICAL') return 'text-red-300';
  if (key === 'HIGH') return 'text-amber-400';
  if (key === 'MEDIUM' || key === 'MODERATE') return 'text-yellow-300';
  return 'text-green-400';
}

export function threatLevelSev(level: ThreatLevel | string | undefined): string {
  const key = String(level || '').toUpperCase();
  if (key === 'CRITICAL') return 'sev-critical';
  if (key === 'HIGH') return 'sev-high';
  if (key === 'MEDIUM' || key === 'MODERATE') return 'sev-medium';
  return 'sev-ok';
}
