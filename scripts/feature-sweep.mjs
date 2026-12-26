const BASE = 'http://127.0.0.1:4002';
const DEMO_REPO = 'https://github.com/octocat/Hello-World';
const rows = [];

async function call(label, method, path, body, expect, timeoutMs = 60000) {
  const t0 = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let status = 'ERR', note = '';
  try {
    const res = await fetch(BASE + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    status = res.status;
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('json')) {
      const json = await res.json();
      note = summarize(json);
      return { label, method, path, status, ms: Date.now() - t0, expect, json, note };
    }
    const buf = Buffer.from(await res.arrayBuffer());
    note = `${ct.split(';')[0]} ${buf.length}B`;
    return { label, method, path, status, ms: Date.now() - t0, expect, note, ok: true };
  } catch (e) {
    note = e.name === 'AbortError' ? `timeout ${timeoutMs}ms` : String(e.message || e);
    return { label, method, path, status, ms: Date.now() - t0, expect, note };
  } finally {
    clearTimeout(timer);
  }
}

function summarize(json) {
  if (!json || typeof json !== 'object') return String(json).slice(0, 90);
  const pick = [];
  if (json.error) pick.push('error=' + String(json.error).slice(0, 120));
  if (json.success !== undefined) pick.push('success=' + json.success);
  if (json.patches) pick.push('patches=' + json.patches.length);
  if (json.repos) pick.push('repos=' + json.repos.length);
  if (json.proposals) pick.push('proposals=' + json.proposals.length);
  if (json.results) pick.push('deps=' + json.results.length + ' outdated=' + (json.summary?.outdated ?? '?'));
  if (json.edits) pick.push('edits=' + json.edits.length);
  if (json.findings) pick.push('findings=' + json.findings.length);
  if (json.tests) pick.push('tests=' + json.tests.length);
  if (json.jobId) pick.push('job=' + json.jobId);
  if (json.signature) pick.push('signature=' + String(json.signature).slice(0, 10) + '…');
  if (json.certificate) pick.push('cert ok');
  if (json.data?.optimizationMetrics) pick.push('analytics ok');
  if (json.data?.config) pick.push('config ok');
  if (json.quotaExceeded) pick.push('QUOTA');
  return pick.join(' ') || Object.keys(json).slice(0, 5).join(',');
}

const first = rows; // placeholder for readability

// ---------- read-only endpoints ----------
const patchesRes = await call('list patches', 'GET', '/patches', null, 200);
rows.push(patchesRes);
const firstId = patchesRes.json?.patches?.[0]?.id;

rows.push(await call('autoscan repo list', 'GET', '/autoscan/repos', null, 200));
rows.push(await call('proposals list', 'GET', '/proposals', null, 200));
rows.push(await call('token analytics', 'GET', '/token-analytics', null, 200));
rows.push(await call('all patches JSON', 'GET', '/patches/download-all', null, 200));
rows.push(await call('all patches ZIP', 'GET', '/patches/download-zip', null, 200));
rows.push(await call('patch ZIP by ids', 'GET', `/patches/download-zip?ids=${firstId || 'nope'}`, null, 200));
rows.push(await call('unknown patch', 'GET', '/patches/does-not-exist', null, 404));

if (firstId) {
  rows.push(await call('one patch', 'GET', `/patches/${firstId}`, null, 200));
  rows.push(await call('patch download', 'GET', `/patches/${firstId}/download`, null, 200));
  rows.push(await call('generate tests', 'POST', `/patches/${firstId}/generate-tests`, {}, 200));
  rows.push(await call('certificate (unsigned)', 'GET', `/patches/${firstId}/certificate`, null, 404));
}

// ---------- validation guards (must be 400, not 500) ----------
for (const p of ['/scan', '/autofix', '/sca', '/dast', '/iac-scan', '/analyze-enhanced', '/compare-context-reduction']) {
  rows.push(await call('guard ' + p, 'POST', p, {}, 400, 15000));
}

// ---------- local business endpoints ----------
rows.push(await call('demo edits', 'POST', '/demo-edits', { repoUrl: DEMO_REPO }, 200));
rows.push(await call('dast', 'POST', '/dast', { targetUrl: 'https://example.com' }, 200));
rows.push(await call('iac scan', 'POST', '/iac-scan', { repoUrl: DEMO_REPO }, 200));
rows.push(await call('context config', 'POST', '/configure-context-reduction', { maxTokens: 64000 }, 200));
rows.push(await call('ci check-run guard', 'POST', '/ci/check-run', {}, 400, 15000));
const reposNow = (await (await fetch(BASE + '/autoscan/repos')).json()).repos || [];
rows.push(await call('autoscan save', 'POST', '/autoscan/repos', { repos: reposNow }, 200));

// ---------- network-backed ----------
rows.push(await call('sca (repo without package.json)', 'POST', '/sca', { repoUrl: DEMO_REPO }, 404, 45000));
rows.push(await call('sca (express package.json)', 'POST', '/sca', { repoUrl: 'https://github.com/expressjs/express' }, 200, 90000));
rows.push(await call('analyze-enhanced (gemini)', 'POST', '/analyze-enhanced', { repoUrl: DEMO_REPO, query: 'security analysis' }, 200, 150000));
rows.push(await call('autofix dry run (gemini)', 'POST', '/autofix', { repoUrl: DEMO_REPO, dryRun: true }, 200, 150000));
rows.push(await call('autofix with supplied edits', 'POST', '/autofix', { repoUrl: DEMO_REPO, dryRun: true, edits: [{ path: 'README.md', updatedContent: '# hi\n', summary: 'smoke test' }] }, 200, 30000));

// ---------- signing + certificate ----------
const signTarget = (await (await fetch(BASE + '/patches')).json()).patches?.[0]?.id;
if (signTarget) {
  rows.push(await call('sign patch', 'POST', `/patches/${signTarget}/sign`, {}, 200, 20000));
  rows.push(await call('certificate JSON', 'GET', `/patches/${signTarget}/certificate`, null, 200));
  rows.push(await call('certificate PDF', 'GET', `/patches/${signTarget}/certificate.pdf`, null, 200, 60000));
}

// ---------- report ----------
const pad = (s, n) => String(s).padEnd(n).slice(0, n);
console.log('\n' + pad('RESULT', 8) + pad('EXPECT', 8) + pad('ms', 8) + pad('ENDPOINT', 44) + 'DETAIL');
console.log('-'.repeat(120));
let bad = 0;
for (const r of rows) {
  const pass = r.status === r.expect;
  if (!pass) bad++;
  const mark = pass ? 'PASS' : 'FAIL';
  console.log(pad(mark, 8) + pad(r.expect, 8) + pad(r.ms, 8) + pad(`${r.method} ${r.path}`, 44) + r.note);
}
console.log('-'.repeat(120));
console.log(`${rows.length - bad}/${rows.length} checks matched their expected status; ${bad} differ(s).`);
