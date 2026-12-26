import fs from 'fs';
import path from 'path';
import { scanFiles, type AuditFile } from '../engine/scan.ts';
import { analyzeTaintWithAst } from '../engine/astTaint.ts';
import type { Pack } from '../engine/rules.ts';

/**
 * Real-world repository scanner benchmark (`npm run eval:real`).
 *
 * Scans an actual directory of source files (defaults to this repo's own
 * `engine/`, `server/`, and `services/` directories) using the deterministic
 * scanner + AST taint analyzer to measure real throughput and finding profile.
 *
 * Usage:
 *   npm run eval:real
 *   npm run eval:real -- --dir path/to/juice-shop
 *   npm run eval:real -- --json
 */

const ALL_PACKS: Pack[] = ['injection', 'secrets', 'crypto', 'config'];
const CODE_EXT = /\.(?:[cm]?ts|[cm]?js|tsx|jsx|py|go|java|rb|php)$/i;
const IGNORE_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.freebuff']);

function collectFiles(rootDir: string, relBase = rootDir, out: AuditFile[] = []): AuditFile[] {
  if (!fs.existsSync(rootDir)) return out;
  for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (IGNORE_DIRS.has(entry.name)) continue;
      collectFiles(path.join(rootDir, entry.name), relBase, out);
    } else if (CODE_EXT.test(entry.name)) {
      const full = path.join(rootDir, entry.name);
      const stat = fs.statSync(full);
      if (stat.size > 200_000) continue;
      const rel = path.relative(relBase, full).replace(/\\/g, '/');
      out.push({ id: rel, name: rel, content: fs.readFileSync(full, 'utf8') });
    }
  }
  return out;
}

const argValue = (flag: string): string | undefined => {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
};

const customDir = argValue('--dir');
const files: AuditFile[] = customDir
  ? collectFiles(path.resolve(customDir), path.resolve(customDir))
  : [
      ...collectFiles(path.join(process.cwd(), 'engine'), process.cwd()),
      ...collectFiles(path.join(process.cwd(), 'server'), process.cwd()),
      ...collectFiles(path.join(process.cwd(), 'services'), process.cwd()),
    ];

const t0 = performance.now();
const report = scanFiles(files, ALL_PACKS, { taintAnalyzer: analyzeTaintWithAst });
const elapsedMs = performance.now() - t0;

const astPaths = report.paths.filter((p) => p.analysisMode === 'ast').length;
const heuristicPaths = report.paths.filter((p) => p.analysisMode === 'heuristic').length;
const locPerSec = elapsedMs > 0 ? Math.round((report.lines / elapsedMs) * 1000) : 0;

const ruleCounts = new Map<string, number>();
for (const f of report.findings) {
  ruleCounts.set(f.ruleId, (ruleCounts.get(f.ruleId) ?? 0) + 1);
}
const topRules = [...ruleCounts.entries()]
  .sort((a, b) => b[1] - a[1])
  .slice(0, 8)
  .map(([ruleId, count]) => ({ ruleId, count }));

const summary = {
  target: customDir ? path.resolve(customDir) : 'self (engine/, server/, services/)',
  filesScanned: report.files,
  linesScanned: report.lines,
  elapsedMs: Number(elapsedMs.toFixed(1)),
  msPerFile: Number((report.files ? elapsedMs / report.files : 0).toFixed(2)),
  locPerSec,
  score: report.score,
  grade: report.grade,
  counts: report.counts,
  totalFindings: report.findings.length,
  taintPaths: { total: report.paths.length, ast: astPaths, heuristic: heuristicPaths },
  topRules,
};

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(summary, null, 2));
} else {
  console.log('\n=== GuardianAI Real-World Repository Benchmark ===');
  console.log(`Target:         ${summary.target}`);
  console.log(`Files / LOC:    ${summary.filesScanned} files / ${summary.linesScanned} LOC`);
  console.log(`Elapsed:        ${summary.elapsedMs} ms (${summary.msPerFile} ms/file, ${summary.locPerSec} LOC/sec)`);
  console.log(`Posture Score:  ${summary.score}/100 (Grade ${summary.grade})`);
  console.log(
    `Findings:       ${summary.totalFindings} (CRITICAL=${summary.counts.CRITICAL}, HIGH=${summary.counts.HIGH}, MEDIUM=${summary.counts.MEDIUM}, LOW=${summary.counts.LOW})`
  );
  console.log(`Taint Paths:    ${summary.taintPaths.total} (AST=${astPaths}, heuristic=${heuristicPaths})`);
  if (topRules.length > 0) {
    console.log('\nTop Rules Triggered:');
    for (const r of topRules) {
      console.log(`  ${r.ruleId.padEnd(22)} ${r.count}`);
    }
  }
  console.log('');
}
