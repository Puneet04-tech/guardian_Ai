import { FILE_CHECKS, RULES } from './rules.ts';

/**
 * Lightweight local RAG (Retrieval-Augmented Generation) engine for GuardianAI's
 * security assistant.
 *
 * Indexes every deterministic security rule, file check, CWE/OWASP mapping, and
 * remediation guide into a TF-IDF vector space and ranks chunks by cosine
 * similarity. Runs offline in milliseconds with zero external vector DB, and
 * exposes clean Recall@k / MRR evaluation helpers.
 */

export interface RagDocument {
  id: string;
  title: string;
  cwe: string;
  owasp: string;
  pack: string;
  severity: string;
  text: string;
  remediation: string;
}

export interface RagHit {
  doc: RagDocument;
  score: number;
}

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'for', 'on', 'with', 'is',
  'are', 'be', 'by', 'from', 'that', 'this', 'it', 'as', 'at', 'can', 'not',
  'any', 'use', 'used', 'using', 'into', 'when', 'your', 'will', 'all', 'its',
]);

export const tokenize = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9\-_]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));

export const buildRuleCorpus = (): RagDocument[] => {
  const docs: RagDocument[] = [];

  for (const r of RULES) {
    docs.push({
      id: r.id,
      title: r.title,
      cwe: r.cwe,
      owasp: r.owasp,
      pack: r.pack,
      severity: r.severity,
      remediation: r.remediation,
      text: `${r.id} ${r.title} ${r.cwe} ${r.owasp} ${r.pack} ${r.severity} ${r.message} ${r.remediation}`,
    });
  }

  for (const c of FILE_CHECKS) {
    docs.push({
      id: c.id,
      title: c.title,
      cwe: c.cwe,
      owasp: c.owasp,
      pack: c.pack,
      severity: c.severity,
      remediation: c.remediation,
      text: `${c.id} ${c.title} ${c.cwe} ${c.owasp} ${c.pack} ${c.severity} ${c.message} ${c.remediation}`,
    });
  }

  return docs;
};

type SparseVec = Map<string, number>;

const cosine = (a: SparseVec, b: SparseVec): number => {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [k, v] of a) {
    normA += v * v;
    const bv = b.get(k);
    if (bv !== undefined) dot += v * bv;
  }
  for (const v of b.values()) normB += v * v;
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
};

export class SecurityRagIndex {
  private docs: RagDocument[];
  private idf = new Map<string, number>();
  private docVecs: SparseVec[] = [];

  constructor(docs: RagDocument[] = buildRuleCorpus()) {
    this.docs = docs;
    this.build();
  }

  private build() {
    const df = new Map<string, number>();
    const tokenLists = this.docs.map((d) => {
      const toks = tokenize(d.text);
      const unique = new Set(toks);
      for (const t of unique) df.set(t, (df.get(t) ?? 0) + 1);
      return toks;
    });

    const N = Math.max(1, this.docs.length);
    for (const [term, count] of df) {
      this.idf.set(term, Math.log((N + 1) / (count + 1)) + 1);
    }

    this.docVecs = tokenLists.map((toks) => this.vectorize(toks));
  }

  private vectorize(tokens: string[]): SparseVec {
    const tf = new Map<string, number>();
    for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
    const vec: SparseVec = new Map();
    for (const [t, count] of tf) {
      const idf = this.idf.get(t);
      if (idf !== undefined) vec.set(t, (1 + Math.log(count)) * idf);
    }
    return vec;
  }

  get size(): number {
    return this.docs.length;
  }

  retrieve(query: string, topK = 3): RagHit[] {
    const qVec = this.vectorize(tokenize(query));
    return this.docs
      .map((doc, idx) => ({ doc, score: cosine(qVec, this.docVecs[idx]) }))
      .filter((h) => h.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }

  formatContext(query: string, topK = 3, maxChars = 1600): string {
    const hits = this.retrieve(query, topK);
    if (hits.length === 0) return '';
    const blocks: string[] = [];
    let used = 0;
    for (const h of hits) {
      const line = `[${h.doc.id} | ${h.doc.cwe} | ${h.doc.owasp} | score=${h.score.toFixed(2)}] ${h.doc.title}: ${h.doc.remediation}`;
      if (used + line.length > maxChars) break;
      blocks.push(line);
      used += line.length + 1;
    }
    return blocks.join('\n');
  }
}

export interface RetrievalEvalCase {
  query: string;
  expectedRuleId: string;
}

export interface RetrievalEvalMetrics {
  cases: number;
  recallAt1: number;
  recallAt3: number;
  mrr: number;
}

export const evaluateRetrieval = (
  index: SecurityRagIndex,
  cases: RetrievalEvalCase[]
): RetrievalEvalMetrics => {
  let hits1 = 0;
  let hits3 = 0;
  let rrSum = 0;

  for (const c of cases) {
    const hits = index.retrieve(c.query, 5);
    const rank = hits.findIndex((h) => h.doc.id === c.expectedRuleId);
    if (rank === 0) hits1 += 1;
    if (rank !== -1 && rank < 3) hits3 += 1;
    if (rank !== -1) rrSum += 1 / (rank + 1);
  }

  const n = Math.max(1, cases.length);
  return {
    cases: cases.length,
    recallAt1: hits1 / n,
    recallAt3: hits3 / n,
    mrr: rrSum / n,
  };
};

export const RAG_EVAL_CASES: RetrievalEvalCase[] = [
  { query: 'SQL injection template string interpolation CWE-89', expectedRuleId: 'sql-template' },
  { query: 'string concatenation SQL query with request params', expectedRuleId: 'sql-concat' },
  { query: 'command injection exec shell input CWE-78', expectedRuleId: 'exec-template' },
  { query: 'spawning shell subprocess with -c flag', expectedRuleId: 'spawn-shell' },
  { query: 'eval runs arbitrary code string CWE-95', expectedRuleId: 'eval-call' },
  { query: 'new Function compiles code from user string', expectedRuleId: 'new-function' },
  { query: 'react dangerouslySetInnerHTML XSS', expectedRuleId: 'dangerous-html' },
  { query: 'assigning untrusted HTML via innerHTML', expectedRuleId: 'innerhtml' },
  { query: 'document.write DOM cross site scripting', expectedRuleId: 'document-write' },
  { query: 'file path traversal readFileSync CWE-22', expectedRuleId: 'path-traversal' },
  { query: 'SSRF outbound request URL validation', expectedRuleId: 'ssrf' },
  { query: 'open redirect unvalidated redirect target', expectedRuleId: 'open-redirect' },
  { query: 'NoSQL injection operator in MongoDB query', expectedRuleId: 'nosql-injection' },
  { query: 'prototype pollution unsafe object merge', expectedRuleId: 'proto-pollution' },
  { query: 'insecure deserialization untrusted payload', expectedRuleId: 'deserialization' },
  { query: 'hardcoded AWS access key secret', expectedRuleId: 'aws-key' },
  { query: 'GitHub personal access token leaked', expectedRuleId: 'github-token' },
  { query: 'Stripe secret API key committed in code', expectedRuleId: 'stripe-key' },
  { query: 'Google Cloud API key hardcoded in source', expectedRuleId: 'google-key' },
  { query: 'Slack bot token hardcoded in repo', expectedRuleId: 'slack-token' },
  { query: 'private RSA PEM key embedded in source file', expectedRuleId: 'private-key' },
  { query: 'database connection string with password URL', expectedRuleId: 'db-url' },
  { query: 'logging sensitive password or secret token', expectedRuleId: 'log-secret' },
  { query: 'weak MD5 hash password crypto', expectedRuleId: 'weak-hash' },
  { query: 'Math.random predictable security token', expectedRuleId: 'weak-random' },
  { query: 'TLS certificate validation rejectUnauthorized false', expectedRuleId: 'tls-off' },
  { query: 'wildcard CORS origin any', expectedRuleId: 'cors-any' },
  { query: 'JWT decode without verifying signature', expectedRuleId: 'jwt-decode' },
  { query: 'CSRF protection disabled in middleware', expectedRuleId: 'csrf-off' },
  { query: 'insecure cookie missing httpOnly or secure flag', expectedRuleId: 'cookie-insecure' },
];
