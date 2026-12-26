export type EvalCategory =
  | 'sqli'
  | 'cmdi'
  | 'code-exec'
  | 'xss'
  | 'path-ssrf'
  | 'secrets'
  | 'crypto'
  | 'config';

export interface EvalCase {
  id: string;
  category: EvalCategory;
  fileName: string;
  vulnerable: boolean;
  expectedRuleIds?: string[];
  code: string;
  /** Verified safe replacement for vulnerable cases (used to benchmark closed-loop verification). */
  fixedCode?: string;
  description: string;
}

/**
 * Labeled benchmark dataset for evaluating GuardianAI's deterministic scanner,
 * AST taint analyzer, and closed-loop patch verifier.
 *
 * Includes paired hard negatives (safe code using similar APIs) to measure true
 * false-positive rates honestly rather than only testing happy-path positives.
 */
export const EVAL_DATASET: EvalCase[] = [
  // ---------- SQL Injection ----------
  {
    id: 'sqli-template-vuln',
    category: 'sqli',
    fileName: 'src/users.ts',
    vulnerable: true,
    expectedRuleIds: ['sql-template'],
    description: 'Template-interpolated SQL query from req.query.id',
    code: `export async function getUser(req: any, db: any) {\n  const id = req.query.id;\n  return db.query(\`SELECT * FROM users WHERE id = \${id}\`);\n}\n`,
    fixedCode: `export async function getUser(req: any, db: any) {\n  const id = req.query.id;\n  return db.query('SELECT * FROM users WHERE id = $1', [id]);\n}\n`,
  },
  {
    id: 'sqli-concat-vuln',
    category: 'sqli',
    fileName: 'src/orders.ts',
    vulnerable: true,
    expectedRuleIds: ['sql-concat'],
    description: 'String-concatenated SQL query with req.params.orderId',
    code: `export async function getOrder(req: any, db: any) {\n  return db.query('SELECT * FROM orders WHERE id = ' + req.params.orderId);\n}\n`,
    fixedCode: `export async function getOrder(req: any, db: any) {\n  return db.query('SELECT * FROM orders WHERE id = $1', [req.params.orderId]);\n}\n`,
  },
  {
    id: 'sqli-param-safe',
    category: 'sqli',
    fileName: 'src/users.ts',
    vulnerable: false,
    description: 'Parameterized SQL query using bound values',
    code: `export async function getUser(req: any, db: any) {\n  const id = req.query.id;\n  return db.query('SELECT * FROM users WHERE id = $1', [id]);\n}\n`,
  },
  {
    id: 'sqli-static-safe',
    category: 'sqli',
    fileName: 'src/health.ts',
    vulnerable: false,
    description: 'Constant SQL health check string',
    code: `export async function ping(db: any) {\n  return db.query('SELECT 1');\n}\n`,
  },

  // ---------- Command Injection ----------
  {
    id: 'cmdi-exec-vuln',
    category: 'cmdi',
    fileName: 'src/ping.ts',
    vulnerable: true,
    expectedRuleIds: ['exec-template'],
    description: 'child_process.exec with interpolated req.query.host',
    code: `import { exec } from 'child_process';\nexport function pingHost(req: any) {\n  const host = req.query.host;\n  return exec(\`ping -c 1 \${host}\`);\n}\n`,
    fixedCode: `import { execFile } from 'child_process';\nexport function pingHost(req: any) {\n  const host = String(req.query.host || '');\n  return execFile('ping', ['-c', '1', host]);\n}\n`,
  },
  {
    id: 'cmdi-execsync-vuln',
    category: 'cmdi',
    fileName: 'src/git.ts',
    vulnerable: true,
    expectedRuleIds: ['exec-template'],
    description: 'execSync with interpolated branch name',
    code: `import { execSync } from 'child_process';\nexport function checkout(branch: string) {\n  return execSync(\`git checkout \${branch}\`);\n}\n`,
    fixedCode: `import { execFileSync } from 'child_process';\nexport function checkout(branch: string) {\n  return execFileSync('git', ['checkout', branch]);\n}\n`,
  },
  {
    id: 'cmdi-execfile-safe',
    category: 'cmdi',
    fileName: 'src/ping.ts',
    vulnerable: false,
    description: 'Safe execFile with explicit argument array',
    code: `import { execFile } from 'child_process';\nexport function pingHost(host: string) {\n  return execFile('ping', ['-c', '1', host]);\n}\n`,
  },
  {
    id: 'cmdi-static-exec-safe',
    category: 'cmdi',
    fileName: 'src/version.ts',
    vulnerable: false,
    description: 'Constant command with no interpolation',
    code: `import { execFile } from 'child_process';\nexport function nodeVersion() {\n  return execFile('node', ['--version']);\n}\n`,
  },

  // ---------- Code Execution ----------
  {
    id: 'code-eval-vuln',
    category: 'code-exec',
    fileName: 'src/calc.ts',
    vulnerable: true,
    expectedRuleIds: ['eval-call'],
    description: 'Direct eval() on request payload',
    code: `export function runExpr(req: any) {\n  return eval(req.body.expr);\n}\n`,
    fixedCode: `export function runExpr(req: any) {\n  return JSON.parse(String(req.body.expr));\n}\n`,
  },
  {
    id: 'code-new-func-vuln',
    category: 'code-exec',
    fileName: 'src/formula.ts',
    vulnerable: true,
    expectedRuleIds: ['new-function'],
    description: 'Dynamic Function constructor',
    code: `export function compile(code: string) {\n  return new Function('x', code);\n}\n`,
    fixedCode: `const OPS: Record<string, (x: number) => number> = { double: (x) => x * 2 };\nexport function compile(name: string) {\n  return OPS[name] ?? ((x) => x);\n}\n`,
  },
  {
    id: 'code-jsonparse-safe',
    category: 'code-exec',
    fileName: 'src/calc.ts',
    vulnerable: false,
    description: 'Safe JSON.parse instead of eval',
    code: `export function parsePayload(raw: string) {\n  return JSON.parse(raw);\n}\n`,
  },
  {
    id: 'code-dispatch-safe',
    category: 'code-exec',
    fileName: 'src/formula.ts',
    vulnerable: false,
    description: 'Explicit function dispatch table',
    code: `const OPS: Record<string, (x: number) => number> = { inc: (x) => x + 1 };\nexport function apply(op: string, x: number) {\n  return (OPS[op] ?? ((n) => n))(x);\n}\n`,
  },

  // ---------- XSS ----------
  {
    id: 'xss-innerhtml-vuln',
    category: 'xss',
    fileName: 'src/banner.ts',
    vulnerable: true,
    expectedRuleIds: ['innerhtml'],
    description: 'Direct innerHTML assignment with variable',
    code: `export function renderBanner(el: HTMLElement, msg: string) {\n  el.innerHTML = msg;\n}\n`,
    fixedCode: `export function renderBanner(el: HTMLElement, msg: string) {\n  el.textContent = msg;\n}\n`,
  },
  {
    id: 'xss-dangerously-vuln',
    category: 'xss',
    fileName: 'src/Card.tsx',
    vulnerable: true,
    expectedRuleIds: ['dangerous-html'],
    description: 'React dangerouslySetInnerHTML usage',
    code: `export function Card({ html }: { html: string }) {\n  return <div dangerouslySetInnerHTML={{ __html: html }} />;\n}\n`,
    fixedCode: `export function Card({ text }: { text: string }) {\n  return <div>{text}</div>;\n}\n`,
  },
  {
    id: 'xss-textcontent-safe',
    category: 'xss',
    fileName: 'src/banner.ts',
    vulnerable: false,
    description: 'Safe textContent assignment',
    code: `export function renderBanner(el: HTMLElement, msg: string) {\n  el.textContent = msg;\n}\n`,
  },
  {
    id: 'xss-jsx-safe',
    category: 'xss',
    fileName: 'src/Card.tsx',
    vulnerable: false,
    description: 'Escaped JSX text interpolation',
    code: `export function Card({ text }: { text: string }) {\n  return <div className="card">{text}</div>;\n}\n`,
  },

  // ---------- Path Traversal / SSRF / Redirect ----------
  {
    id: 'path-traversal-vuln',
    category: 'path-ssrf',
    fileName: 'src/files.ts',
    vulnerable: true,
    expectedRuleIds: ['path-traversal'],
    description: 'fs.readFile joined directly with req.query.file',
    code: `import fs from 'fs';\nexport function load(req: any) {\n  return fs.readFileSync('/data/' + req.query.file, 'utf8');\n}\n`,
    fixedCode: `import fs from 'fs';\nimport path from 'path';\nexport function load(req: any) {\n  const name = path.basename(String(req.query.file || ''));\n  return fs.readFileSync(path.join('/data', name), 'utf8');\n}\n`,
  },
  {
    id: 'ssrf-fetch-vuln',
    category: 'path-ssrf',
    fileName: 'src/proxy.ts',
    vulnerable: true,
    expectedRuleIds: ['ssrf'],
    description: 'fetch() called directly with req.query.url',
    code: `export async function proxy(req: any) {\n  return fetch(req.query.url);\n}\n`,
    fixedCode: `const ALLOW = new Set(['https://api.example.com']);\nexport async function proxy(req: any) {\n  const url = String(req.query.url || '');\n  if (!ALLOW.has(url)) throw new Error('blocked');\n  return fetch(url);\n}\n`,
  },
  {
    id: 'path-basename-safe',
    category: 'path-ssrf',
    fileName: 'src/files.ts',
    vulnerable: false,
    description: 'fs.readFileSync using sanitized path.basename',
    code: `import fs from 'fs';\nimport path from 'path';\nexport function load(file: string) {\n  return fs.readFileSync(path.join('/data', path.basename(file)), 'utf8');\n}\n`,
  },
  {
    id: 'ssrf-fixed-host-safe',
    category: 'path-ssrf',
    fileName: 'src/proxy.ts',
    vulnerable: false,
    description: 'fetch() to fixed constant URL',
    code: `export async function fetchStatus() {\n  return fetch('https://api.example.com/status');\n}\n`,
  },

  // ---------- Secrets ----------
  {
    id: 'secret-github-vuln',
    category: 'secrets',
    fileName: 'src/config.ts',
    vulnerable: true,
    expectedRuleIds: ['github-token'],
    description: 'Hardcoded GitHub PAT pattern',
    code: `export const GITHUB_TOKEN = 'ghp_1234567890abcdef1234567890abcdef1234';\n`,
    fixedCode: `export const GITHUB_TOKEN = process.env.GITHUB_TOKEN ?? '';\n`,
  },
  {
    id: 'secret-aws-vuln',
    category: 'secrets',
    fileName: 'src/aws.ts',
    vulnerable: true,
    expectedRuleIds: ['aws-key'],
    description: 'Hardcoded AWS access key id pattern',
    code: `export const awsKey = 'AKIAIOSFODNN7EXAMPLE';\n`,
    fixedCode: `export const awsKey = process.env.AWS_ACCESS_KEY_ID ?? '';\n`,
  },
  {
    id: 'secret-env-safe',
    category: 'secrets',
    fileName: 'src/config.ts',
    vulnerable: false,
    description: 'Secret read from process.env',
    code: `export const GITHUB_TOKEN = process.env.GITHUB_TOKEN ?? '';\nexport const API_KEY = process.env.API_KEY ?? '';\n`,
  },
  {
    id: 'secret-placeholder-safe',
    category: 'secrets',
    fileName: 'src/config.example.ts',
    vulnerable: false,
    description: 'Explicit placeholder string',
    code: `export const apiKey = 'your_api_key_here';\n`,
  },

  // ---------- Weak Crypto ----------
  {
    id: 'crypto-md5-vuln',
    category: 'crypto',
    fileName: 'src/hash.ts',
    vulnerable: true,
    expectedRuleIds: ['weak-hash'],
    description: 'MD5 used via Node crypto.createHash',
    code: `import crypto from 'crypto';\nexport function digest(v: string) {\n  return crypto.createHash('md5').update(v).digest('hex');\n}\n`,
    fixedCode: `import crypto from 'crypto';\nexport function digest(v: string) {\n  return crypto.createHash('sha256').update(v).digest('hex');\n}\n`,
  },
  {
    id: 'crypto-random-vuln',
    category: 'crypto',
    fileName: 'src/token.ts',
    vulnerable: true,
    expectedRuleIds: ['weak-random'],
    description: 'Math.random used to generate security token',
    code: `export function makeToken() {\n  const token = Math.random().toString(36).slice(2);\n  return token;\n}\n`,
    fixedCode: `import crypto from 'crypto';\nexport function makeToken() {\n  return crypto.randomUUID();\n}\n`,
  },
  {
    id: 'crypto-sha256-safe',
    category: 'crypto',
    fileName: 'src/hash.ts',
    vulnerable: false,
    description: 'SHA-256 digest via crypto.createHash',
    code: `import crypto from 'crypto';\nexport function digest(v: string) {\n  return crypto.createHash('sha256').update(v).digest('hex');\n}\n`,
  },
  {
    id: 'crypto-randomuuid-safe',
    category: 'crypto',
    fileName: 'src/token.ts',
    vulnerable: false,
    description: 'CSPRNG token via crypto.randomUUID()',
    code: `import crypto from 'crypto';\nexport function makeToken() {\n  return crypto.randomUUID();\n}\n`,
  },

  // ---------- Config ----------
  {
    id: 'config-cors-vuln',
    category: 'config',
    fileName: 'src/server.ts',
    vulnerable: true,
    expectedRuleIds: ['cors-any'],
    description: 'Wildcard CORS origin',
    code: `import cors from 'cors';\nexport const mw = cors({ origin: '*' });\n`,
    fixedCode: `import cors from 'cors';\nexport const mw = cors({ origin: ['https://app.example.com'] });\n`,
  },
  {
    id: 'config-tls-vuln',
    category: 'config',
    fileName: 'src/tls.ts',
    vulnerable: true,
    expectedRuleIds: ['tls-off'],
    description: 'TLS certificate validation disabled',
    code: `export const agentOpts = { rejectUnauthorized: false };\n`,
    fixedCode: `export const agentOpts = { rejectUnauthorized: true };\n`,
  },
  {
    id: 'config-cors-safe',
    category: 'config',
    fileName: 'src/server.ts',
    vulnerable: false,
    description: 'Explicit CORS allowlist',
    code: `import cors from 'cors';\nexport const mw = cors({ origin: ['https://app.example.com'] });\n`,
  },
  {
    id: 'config-tls-safe',
    category: 'config',
    fileName: 'src/tls.ts',
    vulnerable: false,
    description: 'TLS certificate validation enabled',
    code: `export const agentOpts = { rejectUnauthorized: true };\n`,
  },
];
