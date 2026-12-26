import type { AuditFile, LocalFinding } from './scan.ts';

/**
 * Lightweight attack-path analysis for browser audits.
 *
 * Keeps the client bundle free of the TypeScript compiler (~3.5 MB). On the
 * server, CLI, and evals, `engine/astTaint.ts` provides `analyzeTaintWithAst`
 * using `ts.createSourceFile` for true variable-aliasing and route resolution.
 */

export interface TaintPath {
  id: string;
  file: string;
  line: number;
  source: string;
  sink: string;
  handler: string | null;
  method: string | null;
  route: string | null;
  severity: LocalFinding['severity'];
  excerpt: string;
  /** Variable propagation chain when resolved via AST, e.g. ["req.query.id", "id"]. */
  chain?: string[];
  analysisMode?: 'ast' | 'heuristic';
}

const SOURCES: { label: string; pattern: RegExp }[] = [
  { label: 'request query', pattern: /\breq\.query\b/ },
  { label: 'request body', pattern: /\breq\.body\b/ },
  { label: 'request params', pattern: /\breq\.params\b/ },
  { label: 'request headers', pattern: /\breq\.headers\b|\breq\.get\(/ },
  { label: 'cookie', pattern: /\breq\.cookies?\b/ },
  { label: 'command line', pattern: /\bprocess\.argv\b/ },
  { label: 'environment', pattern: /\bprocess\.env\./ },
  { label: 'uploaded file', pattern: /\breq\.file\b|\bformidable\b|\bmulter\b/ },
];

export const TAINT_SINKS: Record<string, string> = {
  'sql-template': 'database query',
  'sql-concat': 'database query',
  'nosql-injection': 'database query',
  'exec-template': 'shell',
  'spawn-shell': 'shell',
  'eval-call': 'code execution',
  'new-function': 'code execution',
  innerhtml: 'DOM',
  'dangerous-html': 'DOM',
  'document-write': 'DOM',
  'res-reflection': 'response body',
  'path-traversal': 'file system',
  ssrf: 'outbound request',
  'open-redirect': 'redirect',
  'proto-pollution': 'object merge',
  deserialization: 'deserializer',
};

const HANDLER = /\b(?:app|router|server|fastify)\.(get|post|put|patch|delete|all|use)\s*\(\s*['"`]([^'"`]+)['"`]/;

export const analyzeTaint = (files: AuditFile[], findings: LocalFinding[]): TaintPath[] => {
  const paths: TaintPath[] = [];

  for (const finding of findings) {
    const sink = TAINT_SINKS[finding.ruleId];
    if (!sink) continue;

    const file = files.find((candidate) => candidate.name === finding.file);
    if (!file) continue;

    const lines = file.content.split(/\r?\n/);
    const start = Math.max(0, finding.line - 4);
    const end = Math.min(lines.length, finding.line + 3);
    let source: string | null = null;

    for (let index = start; index < end; index += 1) {
      const found = SOURCES.find((candidate) => candidate.pattern.test(lines[index]));
      if (found) {
        source = found.label;
        break;
      }
    }
    if (!source) continue;

    let handler: string | null = null;
    let method: string | null = null;
    let route: string | null = null;
    const lookback = Math.max(0, finding.line - 25);
    for (let index = finding.line - 1; index >= lookback; index -= 1) {
      const match = HANDLER.exec(lines[index]);
      if (match) {
        method = match[1].toUpperCase();
        route = match[2];
        handler = `${method} ${route}`;
        break;
      }
    }

    paths.push({
      id: `${finding.key}|${source}`,
      file: finding.file,
      line: finding.line,
      source,
      sink,
      handler,
      method,
      route,
      severity: finding.severity,
      excerpt: finding.excerpt,
      analysisMode: 'heuristic',
    });
  }

  return paths.sort((a, b) => (a.handler ? 0 : 1) - (b.handler ? 0 : 1));
};
