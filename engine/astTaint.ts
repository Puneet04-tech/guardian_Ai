import ts from 'typescript';
import type { AuditFile, LocalFinding } from './scan.ts';
import { analyzeTaint, TAINT_SINKS, type TaintPath } from './taint.ts';

/**
 * Compiler-API (AST) intra-file taint and syntax verification.
 *
 * Uses TypeScript's parser (`ts.createSourceFile`) rather than regex line
 * windows so it can:
 *  - detect syntax errors introduced by LLM-generated patches,
 *  - track tainted identifiers across variable assignments & destructuring
 *    inside a function scope (e.g. `const { id } = req.query; const sql = ...`),
 *  - resolve the true enclosing route handler via AST ancestors instead of
 *    a fixed line lookback.
 */

export interface SyntaxDiagnostic {
  line: number;
  column: number;
  code: number;
  message: string;
}

export interface AstTaintFlow {
  file: string;
  line: number;
  source: string;
  sink: string;
  chain: string[];
  handler: string | null;
  method: string | null;
  route: string | null;
  analysisMode: 'ast';
}

const JS_TS_EXT = /\.(?:[cm]?ts|[cm]?js|tsx|jsx)$/i;

const scriptKindFor = (fileName: string): ts.ScriptKind => {
  if (/\.tsx$/i.test(fileName)) return ts.ScriptKind.TSX;
  if (/\.jsx$/i.test(fileName)) return ts.ScriptKind.JSX;
  if (/\.[cm]?js$/i.test(fileName)) return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
};

export const isParseableScript = (fileName: string): boolean => JS_TS_EXT.test(fileName);

export const parseSourceFile = (fileName: string, content: string): ts.SourceFile =>
  ts.createSourceFile(
    fileName,
    content,
    ts.ScriptTarget.Latest,
    /* setParentNodes */ true,
    scriptKindFor(fileName)
  );

/** Returns parser syntax diagnostics (empty array when code parses cleanly). */
export const checkSyntaxDiagnostics = (fileName: string, content: string): SyntaxDiagnostic[] => {
  if (!isParseableScript(fileName)) return [];
  const sf = parseSourceFile(fileName, content);
  const raw: readonly ts.DiagnosticWithLocation[] = (sf as any).parseDiagnostics ?? [];
  return raw.map((d) => {
    const pos = sf.getLineAndCharacterOfPosition(d.start ?? 0);
    return {
      line: pos.line + 1,
      column: pos.character + 1,
      code: d.code,
      message: ts.flattenDiagnosticMessageText(d.messageText, ' '),
    };
  });
};

const SOURCE_PROPERTIES = new Map<string, string>([
  ['req.query', 'request query'],
  ['req.body', 'request body'],
  ['req.params', 'request params'],
  ['req.headers', 'request headers'],
  ['req.cookies', 'cookie'],
  ['req.cookie', 'cookie'],
  ['req.file', 'uploaded file'],
  ['req.files', 'uploaded file'],
  ['process.argv', 'command line'],
  ['process.env', 'environment'],
]);

const SOURCE_CALLS = new Map<string, string>([
  ['req.get', 'request headers'],
  ['req.header', 'request headers'],
]);

const ROUTE_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'all', 'use']);
const ROUTE_RECEIVERS = new Set(['app', 'router', 'server', 'fastify', 'api']);

interface TaintBinding {
  source: string;
  chain: string[];
}

const getMemberPath = (node: ts.Node): string | null => {
  if (ts.isPropertyAccessExpression(node)) {
    const left = getMemberPath(node.expression);
    return left ? `${left}.${node.name.text}` : null;
  }
  if (ts.isIdentifier(node)) return node.text;
  return null;
};

/** Inspect an expression to see if it directly reads or propagates a tainted value. */
const findTaintInExpression = (
  node: ts.Node,
  bindings: Map<string, TaintBinding>
): TaintBinding | null => {
  if (ts.isIdentifier(node)) {
    const hit = bindings.get(node.text);
    if (hit) return hit;
  }

  if (ts.isPropertyAccessExpression(node)) {
    const full = getMemberPath(node);
    if (full) {
      for (const [prefix, label] of SOURCE_PROPERTIES) {
        if (full === prefix || full.startsWith(`${prefix}.`)) {
          return { source: label, chain: [full] };
        }
      }
    }
  }

  if (ts.isCallExpression(node)) {
    const callee = getMemberPath(node.expression);
    if (callee && SOURCE_CALLS.has(callee)) {
      return { source: SOURCE_CALLS.get(callee)!, chain: [`${callee}()`] };
    }
  }

  if (ts.isElementAccessExpression(node)) {
    const target = getMemberPath(node.expression);
    if (target) {
      for (const [prefix, label] of SOURCE_PROPERTIES) {
        if (target === prefix || target.startsWith(`${prefix}.`)) {
          return { source: label, chain: [`${target}[*]`] };
        }
      }
    }
  }

  let found: TaintBinding | null = null;
  ts.forEachChild(node, (child) => {
    if (!found) found = findTaintInExpression(child, bindings);
  });
  return found;
};

const isFunctionScope = (node: ts.Node): boolean =>
  ts.isFunctionDeclaration(node) ||
  ts.isFunctionExpression(node) ||
  ts.isArrowFunction(node) ||
  ts.isMethodDeclaration(node);

/** Walk AST ancestors to find the enclosing Express/Fastify route handler. */
const findEnclosingRoute = (
  node: ts.Node
): { handler: string; method: string; route: string } | null => {
  let cur: ts.Node | undefined = node.parent;
  while (cur) {
    if (ts.isCallExpression(cur) && ts.isPropertyAccessExpression(cur.expression)) {
      const methodName = cur.expression.name.text.toLowerCase();
      const receiver = getMemberPath(cur.expression.expression);
      if (
        receiver &&
        ROUTE_RECEIVERS.has(receiver.split('.').pop() || '') &&
        ROUTE_METHODS.has(methodName) &&
        cur.arguments.length >= 1 &&
        ts.isStringLiteralLike(cur.arguments[0])
      ) {
        const method = methodName.toUpperCase();
        const route = cur.arguments[0].text;
        return { handler: `${method} ${route}`, method, route };
      }
    }
    cur = cur.parent;
  }
  return null;
};

const recordBinding = (
  name: ts.BindingName,
  taint: TaintBinding,
  bindings: Map<string, TaintBinding>
) => {
  if (ts.isIdentifier(name)) {
    bindings.set(name.text, {
      source: taint.source,
      chain: [...taint.chain, name.text],
    });
    return;
  }
  if (ts.isObjectBindingPattern(name)) {
    for (const el of name.elements) {
      if (ts.isIdentifier(el.name)) {
        bindings.set(el.name.text, {
          source: taint.source,
          chain: [...taint.chain, el.name.text],
        });
      }
    }
    return;
  }
  if (ts.isArrayBindingPattern(name)) {
    for (const el of name.elements) {
      if (ts.isBindingElement(el) && ts.isIdentifier(el.name)) {
        bindings.set(el.name.text, {
          source: taint.source,
          chain: [...taint.chain, el.name.text],
        });
      }
    }
  }
};

/**
 * Collect intra-file taint bindings for every function/file scope and match
 * them against reported sink findings.
 */
export const analyzeAstTaint = (
  files: AuditFile[],
  findings: LocalFinding[],
  sinks: Record<string, string>
): Map<string, AstTaintFlow> => {
  const result = new Map<string, AstTaintFlow>();
  const findingsByFile = new Map<string, LocalFinding[]>();

  for (const f of findings) {
    if (!sinks[f.ruleId]) continue;
    const list = findingsByFile.get(f.file) ?? [];
    list.push(f);
    findingsByFile.set(f.file, list);
  }

  for (const file of files) {
    if (!isParseableScript(file.name)) continue;
    const fileFindings = findingsByFile.get(file.name);
    if (!fileFindings || fileFindings.length === 0) continue;

    const sf = parseSourceFile(file.name, file.content);
    const byLine = new Map<number, LocalFinding[]>();
    for (const f of fileFindings) {
      const list = byLine.get(f.line) ?? [];
      list.push(f);
      byLine.set(f.line, list);
    }

    const visit = (node: ts.Node, scopeBindings: Map<string, TaintBinding>) => {
      // Child scopes inherit read-only bindings from parent scopes.
      const bindings = isFunctionScope(node) ? new Map(scopeBindings) : scopeBindings;

      if (ts.isVariableDeclaration(node) && node.initializer) {
        const taint = findTaintInExpression(node.initializer, bindings);
        if (taint) {
          recordBinding(node.name, taint, bindings);
        }
      } else if (
        ts.isBinaryExpression(node) &&
        node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
        ts.isIdentifier(node.left)
      ) {
        const taint = findTaintInExpression(node.right, bindings);
        if (taint) {
          bindings.set(node.left.text, {
            source: taint.source,
            chain: [...taint.chain, node.left.text],
          });
        }
      }

      const startLine = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
      const lineFindings = byLine.get(startLine);
      if (lineFindings && (ts.isCallExpression(node) || ts.isBinaryExpression(node) || ts.isNewExpression(node) || ts.isJsxAttribute(node))) {
        const taint = findTaintInExpression(node, bindings);
        if (taint) {
          const routeInfo = findEnclosingRoute(node);
          for (const f of lineFindings) {
            if (!result.has(f.key)) {
              result.set(f.key, {
                file: file.name,
                line: f.line,
                source: taint.source,
                sink: sinks[f.ruleId],
                chain: taint.chain,
                handler: routeInfo?.handler ?? null,
                method: routeInfo?.method ?? null,
                route: routeInfo?.route ?? null,
                analysisMode: 'ast',
              });
            }
          }
        }
      }

      ts.forEachChild(node, (child) => visit(child, bindings));
    };

    visit(sf, new Map());
  }

  return result;
};

/**
 * Drop-in server/CLI taint analyzer: prefers AST-resolved flows for JS/TS
 * files and falls back to the lightweight window check for other languages.
 */
export const analyzeTaintWithAst = (
  files: AuditFile[],
  findings: LocalFinding[]
): TaintPath[] => {
  const astFlows = analyzeAstTaint(files, findings, TAINT_SINKS);
  const heuristic = analyzeTaint(files, findings);
  const byFinding = new Map<string, TaintPath>();

  for (const p of heuristic) {
    const key = p.id.split('|').slice(0, -1).join('|');
    byFinding.set(key, p);
  }

  for (const f of findings) {
    const ast = astFlows.get(f.key);
    if (!ast) continue;
    byFinding.set(f.key, {
      id: `${f.key}|${ast.source}`,
      file: f.file,
      line: f.line,
      source: ast.source,
      sink: ast.sink,
      handler: ast.handler,
      method: ast.method,
      route: ast.route,
      severity: f.severity,
      excerpt: f.excerpt,
      chain: ast.chain,
      analysisMode: 'ast',
    });
  }

  return [...byFinding.values()].sort((a, b) => (a.handler ? 0 : 1) - (b.handler ? 0 : 1));
};
