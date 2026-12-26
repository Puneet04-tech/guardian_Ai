import fetch from 'node-fetch';
import { generateText, groqTpm } from './llm.ts';
import { parsePatchResponse, verifyEdits } from './patchGuard.ts';
import { planContext } from './repoAudit.ts';
import { exec as _exec } from 'child_process';
import { promisify } from 'util';

const exec = promisify(_exec);

console.log('Loaded geminiServer module');

const USE_GEMINI_CLI = (process.env.USE_GEMINI_CLI === 'true' || process.env.VITE_USE_GEMINI_CLI === 'true');
const GCLOUD_PROJECT = process.env.VITE_VERTEX_PROJECT_ID || process.env.VITE_GCLOUD_PROJECT || process.env.GCLOUD_PROJECT || '';
const GCLOUD_LOCATION = process.env.VITE_VERTEX_LOCATION || process.env.VITE_GCLOUD_LOCATION || process.env.GCLOUD_LOCATION || 'us-central1';

async function callGeminiCli(systemPrompt: string, userPrompt: string, jsonMode: boolean = false) {
  const prompt = `${systemPrompt}\n\n${userPrompt}`;
  const finalPrompt = jsonMode ? `${prompt}\n\nIMPORTANT: Respond with ONLY valid JSON. No additional text or markdown.` : prompt;
  const payload = JSON.stringify({ instances: [{ content: finalPrompt }] });

  // Candidate command variants to try (aligned with Google Cloud CLI patterns)
  const candidates = [
    // gcloud ai models predict --model=gemini-2.5-flash --region=... --project=... --json-request='{"instances":[{"content":"..."}]}' --format=json
    [`gcloud`, `ai`, `models`, `predict`, `--model=gemini-2.5-flash`, `--region=${GCLOUD_LOCATION}`, GCLOUD_PROJECT ? `--project=${GCLOUD_PROJECT}` : '', `--json-request=${payload}`, `--format=json`],
    // gcloud alpha ai models predict (alpha/beta may expose the same command)
    [`gcloud`, `alpha`, `ai`, `models`, `predict`, `--model=gemini-2.5-flash`, `--region=${GCLOUD_LOCATION}`, GCLOUD_PROJECT ? `--project=${GCLOUD_PROJECT}` : '', `--json-request=${payload}`, `--format=json`],
    [`gcloud`, `ai`, `generate-text`, `--model=gemini-2.5-flash`, `--location=${GCLOUD_LOCATION}`, GCLOUD_PROJECT ? `--project=${GCLOUD_PROJECT}` : '', `--input=${JSON.stringify(finalPrompt)}`, `--format=json`]
  ];

  for (const parts of candidates) {
    const cmd = parts.filter(Boolean).join(' ');
    try {
      const { stdout, stderr } = await exec(cmd, { timeout: 20000, maxBuffer: 10 * 1024 * 1024 });
      if (!stdout || stdout.trim().length === 0) {
        // Try next candidate
        continue;
      }
      // Some gcloud outputs JSON with logs; try to extract the first JSON object or string
      const out = stdout.trim();
      // Attempt to parse JSON
      try {
        const parsed = JSON.parse(out);
        // Response shape varies; try to find text content
        // Example: { predictions: [ { content: '...' } ] } or other shapes
        let text = '';
        if (parsed.predictions && Array.isArray(parsed.predictions) && parsed.predictions[0]) {
          text = parsed.predictions[0].content || parsed.predictions[0].text || JSON.stringify(parsed.predictions[0]);
        } else if (parsed[0] && parsed[0].content) {
          text = parsed[0].content;
        } else if (parsed.text) {
          text = parsed.text;
        } else {
          text = out;
        }
        console.log('Gemini CLI: command succeeded, using CLI output.');
        return String(text || out);
      } catch (e) {
        // Not JSON — return raw text
        console.log('Gemini CLI: command succeeded, raw output used.');
        return out;
      }
    } catch (e: any) {
      // gcloud not found or command failed; try next
      // Log for diagnostics but don't crash
      console.warn('gcloud candidate failed:', { cmd, reason: e?.message || e, stderr: (e?.stderr || '').toString?.() });
      continue;
    }
  }
  throw new Error('GCloudCLIUnavailable');
}

const callGeminiServer = async (systemPrompt: string, userPrompt: string, jsonMode: boolean = false) => {
  // Try CLI if enabled and available; fallback to SDK
  if (USE_GEMINI_CLI) {
    try {
      const s = await callGeminiCli(systemPrompt, userPrompt, jsonMode);
      return s;
    } catch (e) {
      console.warn('Gemini CLI failed or unavailable, falling back to SDK:', e?.message || e);
    }
  }

  // Groq answers when GROQ_API_KEY is set, Gemini otherwise (see server/llm.ts).
  const result = await generateText({
    systemPrompt,
    userPrompt,
    jsonMode,
    temperature: 0.2,
    maxOutputTokens: 16384,
  });
  return result.text || '';
};

const encodePath = (path: string) => path.split('/').map(encodeURIComponent).join('/');

const fetchText = async (baseUrl: string, path: string, headers: any) => {
  try {
    const res = await fetch(`${baseUrl}/contents/${encodePath(path)}`, { headers });
    if (!res.ok) return '';
    const data: any = await res.json();
    return Buffer.from(data.content, 'base64').toString('utf8');
  } catch (e) { return ''; }
};

const fetchGitHubContextServer = async (repoUrl: string, githubToken?: string, priorityPaths: string[] = []) => {
  const match = repoUrl.match(/github\.com\/([^\/]+)\/([^\/]+)/);
  if (!match) throw new Error('Invalid GitHub URL');
  const owner = match[1];
  const repo = match[2];
  const baseUrl = `https://api.github.com/repos/${owner}/${repo}`;
  const headers: any = { Accept: 'application/vnd.github.v3+json' };
  if (githubToken) headers.Authorization = `Bearer ${githubToken}`;

  const readme = await fetchText(baseUrl, 'README.md', headers);
  const packageJson = await fetchText(baseUrl, 'package.json', headers);

  // fetch tree
  let fileList: string[] = [];
  try {
    let treeRes = await fetch(`${baseUrl}/git/trees/main?recursive=1`, { headers });
    if (!treeRes.ok) treeRes = await fetch(`${baseUrl}/git/trees/master?recursive=1`, { headers });
    const data: any = await treeRes.json();
    if (data && data.tree) fileList = data.tree.filter((i: any) => i.type === 'blob').map((i: any) => i.path);
  } catch (e) { }

  const criticalFiles: { path: string, content: string }[] = [];
  // Every file that is sent to the model is stored here in full. A patch may
  // only touch one of these paths, so the model can never invent a path and the
  // original content is available for the size check.
  const originals = new Map<string, string>();

  const wanted = [...new Set(priorityPaths.map((p) => String(p || '').replace(/^[./]+/, '')))]
    .filter((p) => p && !p.includes('..'))
    .slice(0, MAX_CONTEXT_FILES);
  const fallback = fileList
    .filter((p) => /\.(ts|tsx|js|jsx|mjs|cjs|py|go|java|rb|php|cs|kt)$/i.test(p))
    .slice(0, MAX_CONTEXT_FILES);
  const candidates = wanted.length > 0 ? wanted : fallback;

  for (const p of candidates) {
    const content = await fetchText(baseUrl, p, headers);
    if (!content) continue;
    if (content.length > MAX_FILE_CHARS) {
      console.warn(`[geminiServer] ${p} is ${content.length} chars; too large to send, skipped.`);
      continue;
    }
    criticalFiles.push({ path: p, content });
  }

  // Fit the prompt into the model window: files with findings first, then the
  // rest, until the character budget is reached. On the Groq free plan the
  // minute cap is 8k tokens, so the patch answer keeps room to itself.
  const { plan, budget } = planForProvider(criticalFiles, wanted);
  console.log(`[geminiServer] context budget ${budget} chars, ${criticalFiles.length} file(s) read.`);
  if (plan.dropped.length > 0) {
    console.warn(`[geminiServer] prompt budget dropped ${plan.dropped.length} file(s): ${plan.dropped.slice(0, 4).join(', ')}`);
  }
  const selected = plan.selected;
  selected.forEach((file) => originals.set(file.path, file.content));

  return { readme, packageJson, structure: fileList.join('\n'), recentCommits: [], criticalFiles: selected, originals };
};

const MAX_CONTEXT_FILES = 12;
const MAX_FILE_CHARS = 120_000;

/**
 * Character budget for one patch prompt. Output needs room for a whole file or
 * two, so the input is capped by the plan's token budget, not by the context
 * window alone.
 */
export const planForProvider = (files: { path: string; content: string }[], wanted: string[]) => {
  const tpm = groqTpm();
  const reserveForAnswer = 3000;
  const budget = Math.max(6000, Math.min(240_000, (tpm - reserveForAnswer) * 4));
  return { plan: planContext(files, wanted, budget), budget };
};

export const generateFixPatchServer = async (repoUrl: string, findings: any[], githubToken?: string) => {
  const priorityPaths = findings.map(f => f.file).filter(Boolean);
  console.log(`[geminiServer] Fetching context for ${repoUrl} with priority paths:`, priorityPaths);
  const context = await fetchGitHubContextServer(repoUrl, githubToken, priorityPaths);
  console.log(`[geminiServer] Fetched ${context.criticalFiles.length} files for context.`);
  if (context.criticalFiles.length === 0) {
    // Without real file content the model can only invent paths, and every edit
    // would be rejected by the guard. Stop here with an actionable message.
    throw new Error('No source file could be read from this repository. Check GITHUB_TOKEN and the repository path.');
  }
  const systemPrompt = `You are CodeFixer, an expert AI security engineer. 
Your task is to analyze the provided source code and fix the specific security vulnerabilities or bugs listed in the "ISSUES" section.

CRITICAL INSTRUCTIONS:
1. PRESERVE THE ORIGINAL CODE: You MUST keep all existing logic, structure, and imports of the file except where a change is strictly required to fix the issue.
2. NO BOILERPLATE: Do NOT replace the file content with generic templates or boilerplate code.
3. SPECIFICITY: Only modify the lines of code that are directly related to the reported findings.
4. FORMAT: Return ONLY a valid JSON array of objects: [{"path": "string", "updatedContent": "string", "summary": "string"}].
5. NO TRUNCATION: Return the COMPLETE file content for each file you modify, not a fragment or a diff.
6. ONLY THE FILES ABOVE: Use the exact paths that are listed in SOURCE FILES CONTEXT. Do not add files.
7. UNCERTAIN: If you cannot return the complete file, leave that file out of the array. Never guess.`;

  const filesBlock = context.criticalFiles.map(f => `FILE: ${f.path}\nORIGINAL CONTENT:\n${f.content}`).join('\n\n');
  const userPrompt = `REPOSITORY: ${repoUrl}
  
REPORTED FINDINGS (JSON):
${JSON.stringify(findings, null, 2)}

SOURCE FILES CONTEXT:
${filesBlock}

TASK:
For each finding that applies to the files above, provide a fix. If a finding is not relevant or you cannot fix it, do not include that file in your response.
Return the updated content for each file as a single JSON array.`;
  console.log(`[geminiServer] Calling AI with prompt length: ${userPrompt.length}`);
  const jsonText = await callGeminiServer(systemPrompt, userPrompt, true);
  console.log(`[geminiServer] AI Response received (length: ${jsonText.length})`);

  const proposed = parsePatchResponse(jsonText);
  const { verified, rejected, reports } = verifyEdits(proposed, context.originals);
  if (rejected.length > 0) {
    console.warn('[geminiServer] rejected edits:', rejected.map((r) => `${r.path}: ${r.reason}`).join(' | '));
  }
  const totalResolved = reports.reduce((sum, r) => sum + r.resolved.length, 0);
  console.log(
    `[geminiServer] ${verified.length} of ${proposed.length} proposed edit(s) passed guards & closed-loop verification (${totalResolved} finding(s) resolved).`
  );
  return verified;
};

export default { generateFixPatchServer };
