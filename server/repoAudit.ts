import { scanFiles, type AuditFile, type AuditReport } from '../engine/scan.ts';
import { analyzeTaintWithAst } from '../engine/astTaint.ts';
import type { Pack } from '../engine/rules.ts';

/**
 * Repository input for the local engine.
 *
 * The browser runs the same engine on pasted files. Here it runs on files read
 * from GitHub, so a repository gets the same rules, scoring, attack paths and
 * fix notes without a model call. The result is also used as the finding list
 * for patch generation when the client sends none.
 */

const API = 'https://api.github.com';
const ALL_PACKS: Pack[] = ['injection', 'secrets', 'crypto', 'config'];
const SOURCE_FILE = /\.(ts|tsx|js|jsx|mjs|cjs|py|go|java|rb|php|cs|kt|swift|scala|sh|sql|yml|yaml|json|env|tf)$/i;
const ENV_EXAMPLE = /(^|\/)\.env\.example$/i;
const SKIP_PATH = /(^|\/)(node_modules|dist|build|vendor|\.git|coverage|test|tests|__tests__|fixtures|docs?)\//i;
const LOCK_FILE = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|npm-shrinkwrap\.json|composer\.lock|cargo\.lock|poetry\.lock|gemfile\.lock)$/i;
const MANIFEST_PATH = /(^|\/)(package\.json|pyproject\.toml|requirements\.txt|go\.mod|cargo\.toml|pom\.xml|build\.gradle|gemfile|composer\.json|dockerfile)$/i;
const ENTRY_PATH = /(^|\/)(index|main|app|server|cli|manage|route|routes)\.(ts|tsx|js|jsx|mjs|cjs|py|go|java|rb|php|cs|kt)$/i;
const CORE_PATH = /(^|\/)(api|routes?|controllers?|handlers?|services?|components?|models?|db|database|lib|engine|core)\//i;

export const MAX_REPO_FILES = 100;
export const MAX_REPO_BYTES = 2_500_000;
export const MAX_CONTEXT_CHARS = 240_000;

/** Entry points, routes, core folders and the manifest come first. */
const priorityScore = (path: string) => {
  let score = 0;
  if (MANIFEST_PATH.test(path)) score += 6;
  if (ENTRY_PATH.test(path)) score += 4;
  if (CORE_PATH.test(path)) score += 2;
  score -= path.split('/').length * 0.05;
  return score;
};

export interface RepoFile {
  path: string;
  content: string;
}

export interface RepoFilesResult {
  repo: string;
  branch: string;
  files: RepoFile[];
  truncated: boolean;
  skipped: number;
}

const parseRepo = (repoUrl: string) => {
  const match = String(repoUrl || '').match(/github\.com\/([^/\s]+)\/([^/\s#?]+)/i);
  if (!match) throw new Error('Use a GitHub URL such as https://github.com/owner/repo');
  return { owner: match[1], repo: match[2].replace(/\.git$/i, '') };
};

const ghHeaders = (token?: string) => {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github.v3+json',
    'User-Agent': 'GuardianAI/1.0',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
};

/** List the tree and read the most useful source files first. */
export const fetchRepoFiles = async (
  repoUrl: string,
  token?: string,
  limits: { maxFiles?: number; maxBytes?: number } = {}
): Promise<RepoFilesResult> => {
  const { owner, repo } = parseRepo(repoUrl);
  const maxFiles = limits.maxFiles ?? MAX_REPO_FILES;
  const maxBytes = limits.maxBytes ?? MAX_REPO_BYTES;
  const headers = ghHeaders(token);

  const repoRes = await fetch(`${API}/repos/${owner}/${repo}`, { headers });
  if (repoRes.status === 401 || repoRes.status === 403) {
    throw new Error('GitHub rejected the token. Set a valid GITHUB_TOKEN in .env.local and restart the API server.');
  }
  if (repoRes.status === 404) {
    throw new Error('GitHub could not find that repository. Check the URL, or set a token that can read it.');
  }
  if (!repoRes.ok) throw new Error(`GitHub responded with ${repoRes.status} while reading the repository.`);

  const repoInfo: any = await repoRes.json().catch(() => ({}));
  const branch = String(repoInfo.default_branch || 'main');

  let tree: any = null;
  for (const candidate of [branch, 'main', 'master']) {
    const res = await fetch(`${API}/repos/${owner}/${repo}/git/trees/${encodeURIComponent(candidate)}?recursive=1`, {
      headers,
    });
    if (res.ok) {
      tree = await res.json();
      break;
    }
  }
  if (!tree || !Array.isArray(tree.tree)) {
    throw new Error('GitHub did not return a file tree for this repository.');
  }

  const all: string[] = tree.tree
    .filter((item: any) => item.type === 'blob' && typeof item.path === 'string')
    .map((item: any) => item.path)
    .filter(
      (path: string) =>
        (SOURCE_FILE.test(path) || ENV_EXAMPLE.test(path)) &&
        !SKIP_PATH.test(path) &&
        !path.endsWith('.min.js') &&
        !LOCK_FILE.test(path)
    );

  const chosen = all
    .map((path, index) => ({ path, index, score: priorityScore(path) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, maxFiles)
    .map((item) => item.path);

  const files: RepoFile[] = [];
  let bytes = 0;
  let skipped = 0;
  const queue = chosen.slice();

  // Four readers at a time keeps a 100-file read quick without a request burst.
  const worker = async () => {
    while (queue.length > 0) {
      const path = queue.shift()!;
      if (bytes >= maxBytes) {
        skipped += 1;
        continue;
      }
      try {
        const raw = await fetch(
          `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path.split('/').map(encodeURIComponent).join('/')}`,
          { headers: { 'User-Agent': 'GuardianAI/1.0', ...(token ? { Authorization: `Bearer ${token}` } : {}) } }
        );
        if (!raw.ok) {
          skipped += 1;
          continue;
        }
        const content = await raw.text();
        if (bytes + content.length > maxBytes) {
          skipped += 1;
          continue;
        }
        bytes += content.length;
        files.push({ path, content });
      } catch {
        skipped += 1;
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, () => worker()));
  const order = new Map(chosen.map((path, index) => [path, index]));
  files.sort((a, b) => (order.get(a.path) ?? 0) - (order.get(b.path) ?? 0));

  return {
    repo: `${owner}/${repo}`,
    branch,
    files,
    truncated: all.length > chosen.length || skipped > 0,
    skipped,
  };
};

export const auditRepo = async (repoUrl: string, token?: string) => {
  const started = Date.now();
  const result = await fetchRepoFiles(repoUrl, token);
  const auditFiles: AuditFile[] = result.files.map((file, index) => ({
    id: `repo-${index}`,
    name: file.path,
    content: file.content,
  }));

  const report: AuditReport = scanFiles(auditFiles, ALL_PACKS, {
    customRules: [],
    suppressions: [],
    taintAnalyzer: analyzeTaintWithAst,
  });

  return {
    repo: result.repo,
    branch: result.branch,
    truncated: result.truncated,
    filesRead: auditFiles.length,
    skipped: result.skipped,
    order:
      report.findings.length > 0
        ? report.findings.slice(0, 12).map((finding) => ({
            file: finding.file,
            line: finding.line,
            severity: finding.severity,
            title: finding.title,
            message: finding.message,
            remediation: finding.remediation,
          }))
        : [],
    report: {
      score: report.score,
      grade: report.grade,
      counts: report.counts,
      findings: report.findings.slice(0, 20),
      suppressed: report.suppressed,
      paths: report.paths.slice(0, 10),
      lines: report.lines,
      files: report.files,
      rulesRun: report.rulesRun,
      elapsedMs: report.elapsedMs,
    },
    tookMs: Date.now() - started,
  };
};

/**
 * Fit files into one prompt. Findings first, then the rest, until the budget is
 * reached. This keeps a Groq request inside the model context window.
 */
export const planContext = (files: RepoFile[], priority: string[], budget = MAX_CONTEXT_CHARS) => {
  const wanted = new Set(priority.map((path) => path.replace(/^[./]+/, '')));
  const ordered = [...files].sort((a, b) => Number(wanted.has(b.path)) - Number(wanted.has(a.path)));

  const selected: RepoFile[] = [];
  const dropped: string[] = [];
  let used = 0;

  for (const file of ordered) {
    if (used + file.content.length > budget) {
      dropped.push(file.path);
      continue;
    }
    selected.push(file);
    used += file.content.length;
  }

  return { selected, dropped, used };
};
