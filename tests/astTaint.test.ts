import { describe, expect, it } from 'vitest';
import { analyzeAstTaint, analyzeTaintWithAst, checkSyntaxDiagnostics } from '../engine/astTaint.ts';
import { scanFiles } from '../engine/scan.ts';

describe('engine/astTaint', () => {
  it('reports empty diagnostics for valid TypeScript', () => {
    const diags = checkSyntaxDiagnostics('ok.ts', 'export const add = (a: number, b: number) => a + b;');
    expect(diags).toEqual([]);
  });

  it('catches syntax errors introduced in patched code', () => {
    const diags = checkSyntaxDiagnostics('broken.ts', 'export function bad( { return 1;');
    expect(diags.length).toBeGreaterThan(0);
    expect(diags[0].line).toBe(1);
  });

  it('tracks tainted variables across destructuring and resolves enclosing route handler', () => {
    const code = `
app.get('/api/users', (req, res) => {
  const { id } = req.query;
  const userId = id;
  return db.query(\`SELECT * FROM users WHERE id = \${userId}\`);
});
`;
    const file = { id: '1', name: 'routes/users.ts', content: code };
    const report = scanFiles([file], ['injection']);
    const sqlFinding = report.findings.find((f) => f.ruleId === 'sql-template');
    expect(sqlFinding).toBeDefined();

    const flows = analyzeAstTaint([file], report.findings, { 'sql-template': 'database query' });
    const flow = flows.get(sqlFinding!.key);
    expect(flow).toBeDefined();
    expect(flow!.analysisMode).toBe('ast');
    expect(flow!.source).toBe('request query');
    expect(flow!.handler).toBe('GET /api/users');
    expect(flow!.chain).toContain('userId');
  });

  it('wires AST taint mode through scanFiles().paths', () => {
    const code = `
router.post('/run', (req, res) => {
  const cmd = req.body.cmd;
  return exec(\`ls \${cmd}\`);
});
`;
    const report = scanFiles(
      [{ id: '2', name: 'routes/run.ts', content: code }],
      ['injection'],
      { taintAnalyzer: analyzeTaintWithAst }
    );
    const path = report.paths.find((p) => p.sink === 'shell');
    expect(path).toBeDefined();
    expect(path!.analysisMode).toBe('ast');
    expect(path!.handler).toBe('POST /run');
    expect(path!.source).toBe('request body');
  });
});
