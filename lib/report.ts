import type { AnalysisResult } from '../types';
import { clampScore, deriveThreatLevel, threatLevelLabel } from './posture.ts';
import { countLabel } from './format.ts';

/* ============================================================
   Report model
   One normalised finding list feeds every export format:
   SARIF (GitHub code scanning), Markdown (review / PR body),
   CSV (spreadsheet triage) and the printable document.
   ============================================================ */

export type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type FindingSource =
  | 'ThreatHunter'
  | 'SecureVault'
  | 'PenTest'
  | 'BugPredictor'
  | 'ArchGuard'
  | 'Malware';

export interface Finding {
  ruleId: string;
  key: string;
  severity: Severity;
  source: FindingSource;
  title: string;
  file: string;
  line?: number;
  detail: string;
  remediation: string;
}

export const SEVERITY_ORDER: Severity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

export const OWASP_TOP_10: { id: string; name: string; keywords: string[] }[] = [
  { id: 'A01:2021', name: 'Broken access control', keywords: ['access control', 'idor', 'authorization', 'auth bypass', 'privilege'] },
  { id: 'A02:2021', name: 'Cryptographic failures', keywords: ['crypto', 'encrypt', 'tls', 'ssl', 'hash', 'plaintext', 'password'] },
  { id: 'A03:2021', name: 'Injection', keywords: ['injection', 'sql', 'xss', 'command', 'eval', 'template', 'xxe'] },
  { id: 'A04:2021', name: 'Insecure design', keywords: ['design', 'business logic', 'race', 'rate limit'] },
  { id: 'A05:2021', name: 'Security misconfiguration', keywords: ['misconfigur', 'debug', 'cors', 'header', 'default'] },
  { id: 'A06:2021', name: 'Vulnerable components', keywords: ['dependency', 'component', 'package', 'outdated', 'cve', 'lodash'] },
  { id: 'A07:2021', name: 'Identification failures', keywords: ['authentication', 'session', 'jwt', 'login', 'credential'] },
  { id: 'A08:2021', name: 'Integrity failures', keywords: ['deserial', 'integrity', 'unsigned', 'supply chain'] },
  { id: 'A09:2021', name: 'Logging failures', keywords: ['logging', 'monitor', 'audit'] },
  { id: 'A10:2021', name: 'Server-side request forgery', keywords: ['ssrf', 'server-side request'] },
];

export const normalizeSeverity = (value?: string): Severity => {
  const v = String(value || '').toUpperCase();
  if (v.startsWith('CRIT')) return 'CRITICAL';
  if (v.startsWith('HIGH')) return 'HIGH';
  if (v.startsWith('MED')) return 'MEDIUM';
  return 'LOW';
};

const slug = (value: string, max = 40) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max) || 'finding';

const buildFindings = (result: AnalysisResult): Finding[] => {
  const out: Finding[] = [];

  const add = (
    source: FindingSource,
    severity: string | undefined,
    title: string | undefined,
    file: string | undefined,
    line: number | undefined,
    detail: string | undefined,
    remediation: string | undefined
  ) => {
    const safeTitle = (title || detail || 'finding').toString().trim();
    const safeFile = (file || '').toString().trim() || 'repository';
    const sev = normalizeSeverity(severity);
    const ruleId = `guardianai/${slug(source)}/${slug(safeTitle)}`;
    out.push({
      ruleId,
      key: `${sev}|${source}|${safeFile}|${line ?? 0}|${safeTitle}`.toLowerCase(),
      severity: sev,
      source,
      title: safeTitle,
      file: safeFile,
      line: typeof line === 'number' && line > 0 ? line : undefined,
      detail: (detail || '').toString().trim(),
      remediation: (remediation || '').toString().trim(),
    });
  };

  (result.threats || []).forEach((t: any) =>
    add(
      'ThreatHunter',
      t?.severity,
      t?.title,
      t?.affectedFiles?.[0],
      undefined,
      [t?.owaspId, t?.description].filter(Boolean).join(' '),
      t?.mitigation
    )
  );

  (result.secrets || []).forEach((s: any) =>
    add('SecureVault', s?.severity, s?.type, s?.file, s?.line, s?.pattern, s?.recommendation)
  );

  (result.pentestFindings || []).forEach((p: any) => {
    if (p?.vulnerable === false) return;
    add(
      'PenTest',
      p?.severity,
      p?.testType ? `${p.testType} on ${p.endpoint || 'endpoint'}` : p?.endpoint,
      p?.endpoint,
      undefined,
      [p?.method, p?.proof].filter(Boolean).join(' '),
      p?.remediation
    );
  });

  (result.bugs || []).forEach((b: any) =>
    add('BugPredictor', b?.severity, b?.pattern || b?.message, b?.file, b?.line, b?.message, b?.fixSuggestion)
  );

  (result.architectureViolations || []).forEach((v: any) =>
    add('ArchGuard', v?.severity, v?.rule, v?.file, v?.line, v?.message, v?.suggestion)
  );

  (result.malwareIndicators || []).forEach((m: any) =>
    add('Malware', m?.severity, m?.type, m?.file, m?.line, m?.description, m?.recommendation)
  );

  return out.sort(
    (a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) || a.file.localeCompare(b.file)
  );
};

export const collectFindings = (result: AnalysisResult): Finding[] => buildFindings(result);

export const countBySeverity = (findings: Finding[]): Record<Severity, number> => {
  const counts: Record<Severity, number> = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
  findings.forEach((f) => {
    counts[f.severity] += 1;
  });
  return counts;
};

export const affectedFileCount = (findings: Finding[]): number =>
  new Set(findings.map((f) => f.file).filter(Boolean)).size;

export const owaspCoverage = (result: AnalysisResult) => {
  const threats = result.threats || [];
  return OWASP_TOP_10.map((category) => {
    const matches = threats.filter((t: any) => {
      const id = String(t?.owaspId || '').slice(0, 4).toUpperCase();
      if (id && category.id.startsWith(id)) return true;
      const text = `${t?.title || ''} ${t?.description || ''} ${t?.category || ''}`.toLowerCase();
      return category.keywords.some((word) => text.includes(word));
    });
    return {
      id: category.id,
      name: category.name,
      findings: matches.length,
      status: matches.length > 0 ? ('FAIL' as const) : ('PASS' as const),
    };
  });
};

/* ---------- SARIF 2.1.0, for GitHub code scanning ---------- */

const sarifLevel = (severity: Severity) =>
  severity === 'CRITICAL' || severity === 'HIGH' ? 'error' : severity === 'MEDIUM' ? 'warning' : 'note';

export const buildSarif = (result: AnalysisResult) => {
  const findings = collectFindings(result);
  const ruleIds = Array.from(new Set(findings.map((f) => f.ruleId)));

  return {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: 'GuardianAI',
            informationUri: 'https://github.com/guardianai',
            version: '1.0.0',
            rules: ruleIds.map((id) => {
              const sample = findings.find((f) => f.ruleId === id)!;
              return {
                id,
                name: sample.title.replace(/[^A-Za-z0-9]+/g, ''),
                shortDescription: { text: sample.title },
                fullDescription: { text: sample.detail || sample.title },
                help: { text: sample.remediation || 'Review the finding and apply the proposed patch.' },
                defaultConfiguration: { level: sarifLevel(sample.severity) },
                properties: { source: sample.source, severity: sample.severity },
              };
            }),
          },
        },
        artifacts: Array.from(new Set(findings.map((f) => f.file))).map((uri) => ({ location: { uri } })),
        results: findings.map((f) => ({
          ruleId: f.ruleId,
          level: sarifLevel(f.severity),
          message: { text: f.detail ? `${f.title} — ${f.detail}` : f.title },
          locations: [
            {
              physicalLocation: {
                artifactLocation: { uri: f.file },
                region: { startLine: f.line || 1 },
              },
            },
          ],
          properties: { source: f.source, severity: f.severity, remediation: f.remediation },
        })),
      },
    ],
  };
};

/* ---------- Markdown ---------- */

const escapeCell = (value: string) => value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');

export const buildMarkdown = (result: AnalysisResult, target?: string): string => {
  const findings = collectFindings(result);
  const counts = countBySeverity(findings);
  const coverage = owaspCoverage(result);
  const posture = result.securityPosture;
  const lines: string[] = [];

  lines.push(`# GuardianAI security report`);
  lines.push('');
  lines.push(`- **Target:** ${result.repoName || target || 'repository'}`);
  lines.push(`- **Generated:** ${new Date().toISOString()}`);
  lines.push(`- **Health score:** ${result.healthScore ?? '—'}/100`);
  if (posture) {
    const score = clampScore(posture.overallScore);
    const level = deriveThreatLevel(score, Number(posture.criticalVulnerabilities) || 0);
    lines.push(`- **Security posture:** ${score}% (${threatLevelLabel(level)})`);
  }
  lines.push(`- **Findings:** ${findings.length} across ${countLabel(affectedFileCount(findings), 'file')}`);
  lines.push('');

  if (result.summary) {
    lines.push('## Summary');
    lines.push('');
    lines.push(result.summary);
    lines.push('');
  }

  lines.push('## Severity breakdown');
  lines.push('');
  lines.push('| Severity | Count |');
  lines.push('| --- | ---: |');
  SEVERITY_ORDER.forEach((s) => lines.push(`| ${s} | ${counts[s]} |`));
  lines.push('');

  lines.push('## OWASP Top 10 coverage');
  lines.push('');
  lines.push('| Category | Findings | Status |');
  lines.push('| --- | ---: | --- |');
  coverage.forEach((c) => lines.push(`| ${c.id} ${escapeCell(c.name)} | ${c.findings} | ${c.status} |`));
  lines.push('');

  lines.push('## Findings');
  lines.push('');
  if (findings.length === 0) {
    lines.push('No findings were produced by the enabled engines.');
    lines.push('');
  }
  SEVERITY_ORDER.forEach((severity) => {
    const group = findings.filter((f) => f.severity === severity);
    if (group.length === 0) return;
    lines.push(`### ${severity} (${group.length})`);
    lines.push('');
    group.forEach((f) => {
      const location = f.line ? `${f.file}:${f.line}` : f.file;
      lines.push(`- **${escapeCell(f.title)}** — \`${location}\` · ${f.source}`);
      if (f.detail) lines.push(`  - ${escapeCell(f.detail)}`);
      if (f.remediation) lines.push(`  - Fix: ${escapeCell(f.remediation)}`);
      lines.push(`  - Rule: \`${f.ruleId}\``);
    });
    lines.push('');
  });

  lines.push('---');
  lines.push('');
  lines.push('Generated by GuardianAI. Pattern rules run locally; Gemini is used for deeper reasoning when a key is configured.');
  lines.push('');

  return lines.join('\n');
};

/* ---------- CSV ---------- */

const csvCell = (value: string | number | undefined) => {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const buildCsv = (result: AnalysisResult): string => {
  const findings = collectFindings(result);
  const rows = [['severity', 'source', 'rule', 'title', 'file', 'line', 'remediation']];
  findings.forEach((f) =>
    rows.push([f.severity, f.source, f.ruleId, f.title, f.file, String(f.line ?? ''), f.remediation])
  );
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
};

/* ---------- JSON with meta ---------- */

export const buildJson = (result: AnalysisResult, target?: string): string =>
  JSON.stringify(
    {
      tool: { name: 'GuardianAI', version: '1.0.0' },
      generatedAt: new Date().toISOString(),
      target: target || result.repoName,
      result,
    },
    null,
    2
  );

/* ---------- files ---------- */

export const downloadText = (filename: string, text: string, mime = 'text/plain;charset=utf-8') => {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

export const reportSlug = (result: AnalysisResult, fallback = 'repository') =>
  slug((result.repoName || fallback).replace('https://github.com/', ''), 60);
