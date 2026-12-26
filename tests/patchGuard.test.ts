import { describe, expect, it } from 'vitest';
import { guardEdits, parsePatchResponse, verifyEdits, verifyPatch } from '../server/patchGuard.ts';

describe('server/patchGuard', () => {
  it('parses valid fenced JSON patches via Zod', () => {
    const raw = '```json\n[{"path":"src/a.ts","updatedContent":"export const x = 1;","summary":"fix"}]\n```';
    const edits = parsePatchResponse(raw);
    expect(edits).toHaveLength(1);
    expect(edits[0].path).toBe('src/a.ts');
  });

  it('handles json_object responses containing brackets inside code strings', () => {
    const obj = JSON.stringify({
      path: 'src/users.ts',
      updatedContent: "return db.query('SELECT * FROM users WHERE id = $1', [id]);",
      summary: 'parameterized query',
    });
    const edits = parsePatchResponse(obj);
    expect(edits).toHaveLength(1);
    expect(edits[0].path).toBe('src/users.ts');
    expect(edits[0].updatedContent).toContain('[id]');
  });

  it('unwraps wrapped patch arrays from json_object mode', () => {
    const wrapped = JSON.stringify({
      patches: [{ path: 'src/a.ts', updatedContent: 'export const x = [1, 2];', summary: 'fix' }],
    });
    const edits = parsePatchResponse(wrapped);
    expect(edits).toHaveLength(1);
    expect(edits[0].path).toBe('src/a.ts');
  });

  it('rejects malformed patch objects that fail Zod schema validation', () => {
    expect(() => parsePatchResponse('[{"path":"src/a.ts"}]')).toThrow(/Invalid patch schema/);
    expect(() => parsePatchResponse('{"not":"an array"}')).toThrow(/Invalid patch schema/);
  });

  it('rescues a truncated JSON array up to the last complete object', () => {
    const truncated = '[{"path":"src/a.ts","updatedContent":"const a = 1;"},{"path":"src/b.ts","updatedCon';
    const edits = parsePatchResponse(truncated);
    expect(edits).toHaveLength(1);
    expect(edits[0].path).toBe('src/a.ts');
  });

  it('blocks path traversal, unknown files, duplicates, and large shrinks', () => {
    const originals = new Map([
      ['src/big.ts', 'x'.repeat(500)],
      ['src/ok.ts', 'export const a = 1;'],
    ]);
    const res = guardEdits(
      [
        { path: '../etc/passwd', updatedContent: 'bad' },
        { path: 'src/unseen.ts', updatedContent: 'bad' },
        { path: 'src/big.ts', updatedContent: 'tiny' },
        { path: 'src/ok.ts', updatedContent: 'export const a = 2;' },
        { path: 'src/ok.ts', updatedContent: 'export const a = 3;' },
      ],
      originals
    );
    expect(res.accepted).toHaveLength(1);
    expect(res.accepted[0].path).toBe('src/ok.ts');
    expect(res.rejected.length).toBe(4);
  });

  it('passes closed-loop verification when a vulnerability is cleanly fixed', () => {
    const before = `export function getUser(req: any, db: any) {\n  return db.query(\`SELECT * FROM users WHERE id = \${req.query.id}\`);\n}\n`;
    const after = `export function getUser(req: any, db: any) {\n  return db.query('SELECT * FROM users WHERE id = $1', [req.query.id]);\n}\n`;
    const result = verifyPatch('src/users.ts', before, after);
    expect(result.passed).toBe(true);
    expect(result.syntaxErrors).toHaveLength(0);
    expect(result.findingsBefore).toBeGreaterThan(0);
    expect(result.findingsAfter).toBe(0);
    expect(result.resolved.length).toBeGreaterThan(0);
  });

  it('rejects a patch that introduces a syntax error', () => {
    const before = `export function run(req: any) { return eval(req.body.x); }\n`;
    const after = `export function run(req: any) { return JSON.parse(req.body.x; }\n`;
    const result = verifyPatch('src/run.ts', before, after);
    expect(result.passed).toBe(false);
    expect(result.syntaxErrors.length).toBeGreaterThan(0);
    expect(result.reason).toMatch(/syntax error/i);
  });

  it('rejects a patch that introduces a new CRITICAL vulnerability', () => {
    const before = `export function run(req: any) { return eval(req.body.x); }\n`;
    const after = `export function run(req: any) { return db.query(\`SELECT \${req.body.x}\`); }\n`;
    const result = verifyPatch('src/run.ts', before, after);
    expect(result.passed).toBe(false);
    expect(result.reason).toMatch(/introduced/i);
  });

  it('verifyEdits combines safety guards and closed-loop verification', () => {
    const before = `export const token = 'ghp_1234567890abcdef1234567890abcdef1234';\n`;
    const after = `export const token = process.env.GITHUB_TOKEN ?? '';\n`;
    const originals = new Map([['src/cfg.ts', before]]);
    const res = verifyEdits([{ path: 'src/cfg.ts', updatedContent: after }], originals);
    expect(res.verified).toHaveLength(1);
    expect(res.rejected).toHaveLength(0);
    expect(res.reports[0].passed).toBe(true);
  });
});
