/**
 * GitHub write operations (branch, commit, pull request).
 *
 * These run under the server's token through /api/github so a repo-scoped
 * credential never ships to the browser.
 */

const API_BASE = '/api';

const jsonHeaders = { 'Content-Type': 'application/json' };

async function ghGet(path: string) {
  const res = await fetch(`${API_BASE}/github?path=${encodeURIComponent(path)}`);
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`GitHub read failed for ${path}: ${res.status} ${detail.slice(0, 300)}`);
  }
  return res.json();
}

async function ghWrite(path: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', body: unknown) {
  const res = await fetch(`${API_BASE}/github`, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({ path, method, body }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`GitHub ${method} failed for ${path}: ${res.status} ${detail.slice(0, 300)}`);
  }
  return res.json();
}

async function getDefaultBranch(owner: string, repo: string) {
  const data = await ghGet(`repos/${owner}/${repo}`);
  return data.default_branch || 'main';
}

export async function createBranch(owner: string, repo: string, branchName: string, base?: string) {
  base = base || (await getDefaultBranch(owner, repo));
  const refData = await ghGet(`repos/${owner}/${repo}/git/ref/heads/${base}`);
  const baseSha = refData.object.sha;
  return ghWrite(`repos/${owner}/${repo}/git/refs`, 'POST', { ref: `refs/heads/${branchName}`, sha: baseSha });
}

export async function createOrUpdateFile(
  owner: string,
  repo: string,
  branch: string,
  path: string,
  content: string,
  message: string
) {
  const encoded = btoa(unescape(encodeURIComponent(content)));
  const body: Record<string, unknown> = { message, content: encoded, branch };

  // A 404 from the proxy means the file does not exist yet, so omit the sha.
  const existing = await fetch(
    `${API_BASE}/github?path=${encodeURIComponent(
      `repos/${owner}/${repo}/contents/${encodeURIComponent(path)}?ref=${branch}`
    )}`
  );
  if (existing.ok) {
    const data = await existing.json().catch(() => null);
    if (data?.sha) body.sha = data.sha;
  }

  return ghWrite(`repos/${owner}/${repo}/contents/${encodeURIComponent(path)}`, 'PUT', body);
}

export async function createPullRequest(
  owner: string,
  repo: string,
  head: string,
  base: string,
  title: string,
  body?: string
) {
  return ghWrite(`repos/${owner}/${repo}/pulls`, 'POST', { title, head, base, body });
}

export default { createBranch, createOrUpdateFile, createPullRequest };
