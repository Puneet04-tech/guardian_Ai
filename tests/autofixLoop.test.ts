import { describe, expect, it } from 'vitest';
import { runRepairLoop } from '../server/autofixLoop.ts';

describe('server/autofixLoop', () => {
  it('succeeds on pass@1 when the first patch verifies cleanly', async () => {
    const res = await runRepairLoop({
      fileName: 'src/users.ts',
      originalCode: 'export const q = (req: any, db: any) => db.query(`SELECT * FROM u WHERE id = ${req.query.id}`);',
      findings: [{ ruleId: 'sql-template', line: 1, cwe: 'CWE-89', remediation: 'Use bound parameters.' }],
      maxAttempts: 3,
      generate: async () => ({
        model: 'mock-1',
        text: JSON.stringify({
          path: 'src/users.ts',
          updatedContent: "export const q = (req: any, db: any) => db.query('SELECT * FROM u WHERE id = $1', [req.query.id]);",
          summary: 'parameterized',
        }),
      }),
    });

    expect(res.passed).toBe(true);
    expect(res.passedAtAttempt).toBe(1);
    expect(res.attemptsUsed).toBe(1);
  });

  it('recovers on attempt 2 using exact syntax-error verifier feedback', async () => {
    const seenPrompts: string[] = [];
    const res = await runRepairLoop({
      fileName: 'src/calc.ts',
      originalCode: 'export function run(req: any) { return eval(req.body.x); }',
      findings: [{ ruleId: 'eval-call', line: 1, cwe: 'CWE-95', remediation: 'Use JSON.parse.' }],
      maxAttempts: 3,
      generate: async ({ attempt, userPrompt }) => {
        seenPrompts.push(userPrompt);
        if (attempt === 1) {
          return {
            model: 'mock-1',
            text: JSON.stringify({
              path: 'src/calc.ts',
              updatedContent: 'export function run(req: any) { return JSON.parse(req.body.x; }',
              summary: 'broken syntax',
            }),
          };
        }
        return {
          model: 'mock-1',
          text: JSON.stringify({
            path: 'src/calc.ts',
            updatedContent: 'export function run(req: any) { return JSON.parse(String(req.body.x)); }',
            summary: 'fixed syntax and eval',
          }),
        };
      },
    });

    expect(res.passed).toBe(true);
    expect(res.passedAtAttempt).toBe(2);
    expect(res.attemptsUsed).toBe(2);
    expect(seenPrompts[1]).toMatch(/Syntax errors/i);
    expect(seenPrompts[1]).toMatch(/VERIFIER FEEDBACK/i);
  });

  it('recovers when attempt 1 re-introduces a HIGH security finding', async () => {
    const seenPrompts: string[] = [];
    const res = await runRepairLoop({
      fileName: 'src/Card.tsx',
      originalCode: 'export function Card({ h }: { h: string }) { return <div dangerouslySetInnerHTML={{ __html: h }} />; }',
      findings: [{ ruleId: 'dangerous-html', line: 1, cwe: 'CWE-79', remediation: 'Render escaped text.' }],
      maxAttempts: 3,
      generate: async ({ attempt, userPrompt }) => {
        seenPrompts.push(userPrompt);
        if (attempt === 1) {
          return {
            model: 'mock-1',
            text: JSON.stringify({
              path: 'src/Card.tsx',
              updatedContent: 'export function Card({ h }: { h: string }) { return <section dangerouslySetInnerHTML={{ __html: h }} />; }',
              summary: 'still unsafe',
            }),
          };
        }
        return {
          model: 'mock-1',
          text: JSON.stringify({
            path: 'src/Card.tsx',
            updatedContent: 'export function Card({ h }: { h: string }) { return <section>{h}</section>; }',
            summary: 'safe escaped JSX',
          }),
        };
      },
    });

    expect(res.passed).toBe(true);
    expect(res.passedAtAttempt).toBe(2);
    expect(seenPrompts[1]).toMatch(/dangerous-html/i);
  });

  it('stops after maxAttempts when verification keeps failing', async () => {
    const res = await runRepairLoop({
      fileName: 'src/bad.ts',
      originalCode: 'export const f = (x: string) => eval(x);',
      findings: [{ ruleId: 'eval-call', line: 1, cwe: 'CWE-95', remediation: 'Remove eval.' }],
      maxAttempts: 2,
      generate: async () => ({ text: 'not-valid-json' }),
    });

    expect(res.passed).toBe(false);
    expect(res.attemptsUsed).toBe(2);
    expect(res.passedAtAttempt).toBeNull();
    expect(res.finalReason).toMatch(/parsing\/validation/i);
  });
});
