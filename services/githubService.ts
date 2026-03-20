const GITHUB_TOKEN = import.meta.env.VITE_GITHUB_TOKEN || "";

if (!GITHUB_TOKEN) {
  console.warn("VITE_GITHUB_TOKEN not set. GitHub actions (branch/PR) will fail without it.");
}

const apiBase = 'https://api.github.com';

const headers = () => ({
  Accept: 'application/vnd.github.v3+json',
  Authorization: GITHUB_TOKEN ? `Bearer ${GITHUB_TOKEN}` : undefined
});

async function getDefaultBranch(owner: string, repo: string) {
  const res = await fetch(`${apiBase}/repos/${owner}/${repo}`, { headers: headers() });
  if (!res.ok) throw new Error(`Failed to get repo: ${res.status}`);
  const data = await res.json();
  return data.default_branch || 'main';
}

export async function createBranch(owner: string, repo: string, branchName: string, base?: string) {
  base = base || await getDefaultBranch(owner, repo);
  // Get base ref sha
  const refRes = await fetch(`${apiBase}/repos/${owner}/${repo}/git/ref/heads/${base}`, { headers: headers() });
  if (!refRes.ok) throw new Error(`Failed to get base ref sha: ${refRes.status}`);
  const refData = await refRes.json();
  const baseSha = refData.object.sha;

  // Create new branch
  const createRes = await fetch(`${apiBase}/repos/${owner}/${repo}/git/refs`, {
    method: 'POST',
    headers: { ...headers(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ ref: `refs/heads/${branchName}`, sha: baseSha })
  });
  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Failed to create branch: ${createRes.status} ${errText}`);
  }
  return await createRes.json();
}

export async function createOrUpdateFile(owner: string, repo: string, branch: string, path: string, content: string, message: string) {
  const encoded = btoa(unescape(encodeURIComponent(content)));
  // Check if file exists
  const getRes = await fetch(`${apiBase}/repos/${owner}/${repo}/contents/${encodeURIComponent(path)}?ref=${branch}`, { headers: headers() });
  let method = 'PUT';
  let body: any = { message, content: encoded, branch };
  if (getRes.ok) {
    const data = await getRes.json();
    body.sha = data.sha;
  }

  const res = await fetch(`${apiBase}/repos/${owner}/${repo}/contents/${encodeURIComponent(path)}`, {
    method,
    headers: { ...headers(), 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Failed to create/update file ${path}: ${res.status} ${t}`);
  }
  return await res.json();
}

export async function createPullRequest(owner: string, repo: string, head: string, base: string, title: string, body?: string) {
  const res = await fetch(`${apiBase}/repos/${owner}/${repo}/pulls`, {
    method: 'POST',
    headers: { ...headers(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, head, base, body })
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Failed to create PR: ${res.status} ${t}`);
  }
  return await res.json();
}

export default { createBranch, createOrUpdateFile, createPullRequest };
