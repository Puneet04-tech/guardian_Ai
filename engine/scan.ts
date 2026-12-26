import type { AnalysisResult, BugAlert, SecretLeak, SecurityThreat } from '../types';
import { SEVERITY_ORDER, type Severity } from '../lib/report.ts';
import { deriveThreatLevel } from '../lib/posture.ts';
import { countLabel } from '../lib/format.ts';
import {
  ENTROPY_THRESHOLD,
  FILE_CHECKS,
  RULES,
  SUSPICIOUS_ASSIGNMENT,
  shannonEntropy,
  type Pack,
} from './rules.ts';
import { analyzeTaint, type TaintPath } from './taint.ts';
import { compileRule, loadCustomRules, type CustomRule } from './customRules.ts';
import { loadSuppressions, type Suppression } from './suppressions.ts';

export interface AuditFile {
  id: string;
  name: string;
  content: string;
}

export interface LocalFinding {
  key: string;
  ruleId: string;
  pack: Pack;
  title: string;
  severity: Severity;
  confidence: number;
  cwe: string;
  owasp: string;
  file: string;
  line: number;
  column: number;
  weight: number;
  excerpt: string;
  message: string;
  remediation: string;
}

export interface AuditReport {
  findings: LocalFinding[];
  suppressed: LocalFinding[];
  paths: TaintPath[];
  counts: Record<Severity, number>;
  score: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  lines: number;
  files: number;
  rulesRun: number;
  customRuleCount: number;
  elapsedMs: number;
  topRisk: LocalFinding[];
}

export interface ScanOptions {
  customRules?: CustomRule[];
  suppressions?: Suppression[];
  /** Optional server-side taint analyzer (e.g. `analyzeTaintWithAst`). */
  taintAnalyzer?: (files: AuditFile[], findings: LocalFinding[]) => TaintPath[];
}

const SEVERITY_WEIGHT: Record<Severity, number> = { CRITICAL: 10, HIGH: 6, MEDIUM: 3, LOW: 1 };

const clip = (value: string, max = 220) => (value.length > max ? `${value.slice(0, max - 1)}…` : value);

export const gradeFor = (score: number): AuditReport['grade'] => {
  if (score >= 90) return 'A';
  if (score >= 78) return 'B';
  if (score >= 62) return 'C';
  if (score >= 42) return 'D';
  return 'F';
};

export const scoreFor = (counts: Record<Severity, number>) =>
  Math.max(
    0,
    Math.min(100, 100 - counts.CRITICAL * 18 - counts.HIGH * 9 - counts.MEDIUM * 4 - counts.LOW)
  );

const activeRules = (packs: Pack[]) => RULES.filter((rule) => packs.includes(rule.pack));
const activeFileChecks = (packs: Pack[]) => FILE_CHECKS.filter((check) => packs.includes(check.pack));

/** Exposure multiplier: files that sit on the request path rank higher. */
const exposureFor = (name: string, line: string) => {
  let factor = 1;
  if (/route|controller|api|handler|server|endpoint/i.test(name)) factor += 0.15;
  if (/\b(?:req|hono|ctx)\./.test(line)) factor += 0.1;
  return Number(factor.toFixed(2));
};

export const scanFiles = (files: AuditFile[], packs: Pack[], options: ScanOptions = {}): AuditReport => {
  const started = performance.now();
  const findings: LocalFinding[] = [];
  const usedKeys = new Set<string>();

  /** Keys ignore line numbers, so a fixed line does not look like a new finding. */
  const keyFor = (ruleId: string, file: string, line: string) => {
    const base = `${ruleId}|${file}|${line.trim().toLowerCase()}`;
    let key = base;
    let n = 1;
    while (usedKeys.has(key)) key = `${base}~${++n}`;
    usedKeys.add(key);
    return key;
  };

  const rules = activeRules(packs);
  const fileChecks = activeFileChecks(packs);
  const customRules = (options.customRules || loadCustomRules())
    .filter((rule) => rule.enabled)
    .map((rule) => ({ rule, compiled: compileRule(rule) }))
    .filter((entry) => entry.compiled.regex);
  let lines = 0;

  files.forEach((file) => {
    const rows = file.content.split(/\r?\n/);
    lines += rows.length;

    rows.forEach((row, index) => {
      if (!row.trim() || row.length > 2000) return;
      const lineNo = index + 1;

      rules.forEach((rule) => {
        const regex = new RegExp(rule.pattern.source, rule.pattern.flags.replace('g', ''));
        const match = regex.exec(row);
        if (!match) return;
        if (rule.filter && !rule.filter(row, match[1] || '')) return;

        const severity = rule.severity;
        findings.push({
          key: keyFor(rule.id, file.name, row),
          ruleId: rule.id,
          pack: rule.pack,
          title: rule.title,
          severity,
          confidence: rule.confidence,
          cwe: rule.cwe,
          owasp: rule.owasp,
          file: file.name,
          line: lineNo,
          column: (match.index || 0) + 1,
          weight: Number((SEVERITY_WEIGHT[severity] * (rule.confidence / 100) * exposureFor(file.name, row)).toFixed(2)),
          excerpt: clip(row.trim()),
          message: rule.message,
          remediation: rule.remediation,
        });
      });

      customRules.forEach(({ rule, compiled }) => {
        const regex = compiled.regex as RegExp;
        regex.lastIndex = 0;
        const match = regex.exec(row);
        if (!match) return;

        findings.push({
          key: keyFor(`custom:${rule.id}`, file.name, row),
          ruleId: rule.id,
          pack: 'custom',
          title: rule.title,
          severity: rule.severity,
          confidence: 100,
          cwe: rule.cwe || 'CWE-0',
          owasp: 'Custom',
          file: file.name,
          line: lineNo,
          column: (match.index || 0) + 1,
          weight: Number((SEVERITY_WEIGHT[rule.severity] * exposureFor(file.name, row)).toFixed(2)),
          excerpt: clip(row.trim()),
          message: `Your rule "${rule.title}" matched this line.`,
          remediation: rule.remediation || 'Review the match and change the code or the rule.',
        });
      });

      if (packs.includes('secrets')) {
        const entropyMatch = SUSPICIOUS_ASSIGNMENT.exec(row);
        if (entropyMatch) {
          const value = entropyMatch[1] || '';
          const entropy = shannonEntropy(value);
          const alreadyKnown = findings.some((f) => f.file === file.name && f.line === lineNo && f.pack === 'secrets');
          if (!alreadyKnown && entropy >= ENTROPY_THRESHOLD) {
            findings.push({
              key: keyFor('high-entropy-value', file.name, row),
              ruleId: 'high-entropy-value',
              pack: 'secrets',
              title: 'High-entropy value in a secret-looking field',
              severity: 'HIGH',
              confidence: Math.min(96, Math.round(40 + entropy * 10)),
              cwe: 'CWE-798',
              owasp: 'A07:2021',
              file: file.name,
              line: lineNo,
              column: (entropyMatch.index || 0) + 1,
              weight: Number((SEVERITY_WEIGHT.HIGH * 0.9 * exposureFor(file.name, row)).toFixed(2)),
              excerpt: clip(row.trim().replace(value, `${value.slice(0, 4)}…`)),
              message: `The value has ${entropy.toFixed(1)} bits of entropy per character, which matches a generated key.`,
              remediation: 'Load the value from the environment and rotate the current key.',
            });
          }
        }
      }
    });

    fileChecks.forEach((check) => {
      if (!check.test(file.name, file.content)) return;
      findings.push({
        key: keyFor(check.id, file.name, 'file'),
        ruleId: check.id,
        pack: check.pack,
        title: check.title,
        severity: check.severity,
        confidence: 80,
        cwe: check.cwe,
        owasp: check.owasp,
        file: file.name,
        line: 1,
        column: 1,
        weight: Number((SEVERITY_WEIGHT[check.severity] * 0.8 * exposureFor(file.name, '')).toFixed(2)),
        excerpt: clip(file.content.split(/\r?\n/)[0] || ''),
        message: check.message,
        remediation: check.remediation,
      });
    });
  });

  findings.sort(
    (a, b) =>
      SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) ||
      b.weight - a.weight ||
      a.file.localeCompare(b.file) ||
      a.line - b.line
  );

  const suppressions = options.suppressions || loadSuppressions();
  const suppressedKeys = new Set(suppressions.map((entry) => entry.key));
  const active = findings.filter((finding) => !suppressedKeys.has(finding.key));
  const suppressed = findings.filter((finding) => suppressedKeys.has(finding.key));

  const counts: Record<Severity, number> = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
  active.forEach((f) => {
    counts[f.severity] += 1;
  });
  const score = scoreFor(counts);

  return {
    findings: active,
    suppressed,
    paths: (options.taintAnalyzer ?? analyzeTaint)(files, active),
    counts,
    score,
    grade: gradeFor(score),
    lines,
    files: files.length,
    rulesRun: rules.length + fileChecks.length + customRules.length,
    customRuleCount: customRules.length,
    elapsedMs: Math.max(1, Math.round(performance.now() - started)),
    topRisk: active.slice(0, 5),
  };
};

/* ---------- adapter: local findings become a report the exporters accept ---------- */

export const toAnalysisResult = (report: AuditReport, target = 'local audit'): AnalysisResult => {
  const bugs: BugAlert[] = [];
  const threats: SecurityThreat[] = [];
  const secrets: SecretLeak[] = [];

  report.findings.forEach((finding, index) => {
    const id = `local-${index}`;
    if (finding.pack === 'secrets') {
      secrets.push({
        id,
        file: finding.file,
        line: finding.line,
        type: 'API_KEY',
        pattern: finding.title,
        severity: finding.severity === 'CRITICAL' ? 'CRITICAL' : 'HIGH',
        value: 'masked',
        recommendation: finding.remediation,
      });
      return;
    }

    if (finding.pack === 'injection') {
      threats.push({
        id,
        title: finding.title,
        severity: finding.severity,
        category: 'OWASP',
        owaspId: finding.owasp,
        cweId: finding.cwe,
        description: finding.message,
        affectedFiles: [finding.file],
        exploitability: Math.round(finding.confidence / 10),
        impact: finding.severity === 'CRITICAL' ? 9 : 6,
        mitigation: finding.remediation,
        references: [],
      });
      return;
    }

    bugs.push({
      id,
      file: finding.file,
      line: finding.line,
      severity: finding.severity === 'CRITICAL' ? 'CRITICAL' : finding.severity === 'HIGH' ? 'HIGH' : 'MEDIUM',
      message: finding.message,
      pattern: finding.title,
      confidence: finding.confidence,
      fixSuggestion: finding.remediation,
    });
  });

  return {
    repoName: target,
    healthScore: report.score,
    summary: `${countLabel(report.findings.length, 'finding')} from ${report.rulesRun} local rules across ${countLabel(report.files, 'file')} and ${report.lines} lines. No model call was made.`,
    bugs,
    threats,
    secrets,
    costs: [],
    decisions: [],
    lineageNodes: [],
    lineageLinks: [],
    architectureViolations: [],
    repositoryFiles: report.findings.map((f) => f.file).filter((v, i, a) => a.indexOf(v) === i),
    securityPosture: {
      overallScore: report.score,
      threatLevel: deriveThreatLevel(report.score, report.counts.CRITICAL, report.counts.HIGH),
      vulnerabilityCount: report.findings.length,
      criticalVulnerabilities: report.counts.CRITICAL,
      encryptionScore: 100 - report.findings.filter((f) => f.pack === 'crypto').length * 8,
      authenticationScore: 100 - report.findings.filter((f) => f.owasp === 'A07:2021').length * 8,
      dataProtectionScore: 100 - report.findings.filter((f) => f.pack === 'secrets').length * 8,
    },
  };
};

export const EXAMPLE_FILE = {
  name: 'src/routes/orders.js',
  content: `const express = require('express');
const crypto = require('crypto');
const { exec } = require('child_process');
const jwt = require('jsonwebtoken');

const app = express();
const STRIPE_SECRET = "` + 'sk_live_' + '51H8xQ2K9mNpQrStUvWxYz123' + `";
const JWT_PASSWORD = "hunter2hunter2";

app.get('/orders', (req, res) => {
  const id = req.query.id;
  db.query(\`SELECT * FROM orders WHERE id = \${id}\`, (err, rows) => {
    res.json(rows);
  });
});

app.get('/report', (req, res) => {
  exec(\`node build-report.js \${req.query.name}\`, (err, out) => res.send(out));
});

app.post('/session', (req, res) => {
  const token = jwt.decode(req.body.token);
  const hash = crypto.createHash('md5').update(req.body.password).digest('hex');
  const reset = Math.random().toString(36).slice(2);
  console.log('login', req.body.password, token, hash, reset);
  res.json({ ok: true });
});

app.get('/fetch', async (req, res) => {
  const page = await fetch(req.query.url);
  res.send(await page.text());
});

module.exports = app;
`,
};
