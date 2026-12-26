import express from 'express';
import { describeLlmError, generateText, llmLabel } from './llm.ts';
import { SecurityRagIndex } from '../engine/rag.ts';
import { TelemetryCollector } from './telemetry.ts';

const ragIndex = new SecurityRagIndex();
export const apiTelemetry = new TelemetryCollector();

/**
 * Server-side proxy for the two third-party services the SPA needs.
 *
 * Before this module existed the browser read `VITE_GEMINI_API_KEY` and
 * `VITE_GITHUB_TOKEN` from the bundle, which meant anyone could open devtools
 * and walk away with both credentials. Everything now goes through here and the
 * secrets stay in the Node process.
 *
 * The route keeps the name `/gemini` and the same request shape, so the client
 * does not change when the provider does. Groq answers when GROQ_API_KEY is
 * set; Gemini answers otherwise.
 */

interface AiProxyOptions {
  githubToken: string;
}

const GITHUB_TIMEOUT_MS = 20_000;

// Small fixed-window limiter. It exists to stop a runaway client loop from
// burning the owner's quota, not as a security boundary.
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 40;

// Only allow read/write paths on api.github.com that this app actually uses.
const GITHUB_PATH_RE = /^(repos|users|orgs|search|git|rate_limit)\/[A-Za-z0-9._\-/?=&%:+~]*$/;

const GITHUB_MISSING_MESSAGE =
  'GitHub is not configured on this server. Set GITHUB_TOKEN in .env.local and restart the API server.';

// The client still reads these codes; they describe the failure, not the vendor.
const STATUS_BY_CODE: Record<string, number> = {
  LLM_KEY_MISSING: 503,
  LLM_INVALID_KEY: 502,
  LLM_RATE_LIMIT: 429,
  LLM_TIMEOUT: 504,
  LLM_PROMPT_TOO_LARGE: 413,
  LLM_BAD_MODEL: 502,
  LLM_EMPTY: 502,
};

const CLIENT_CODE: Record<string, string> = {
  LLM_KEY_MISSING: 'GEMINI_KEY_MISSING',
  LLM_INVALID_KEY: 'GEMINI_INVALID_KEY',
  LLM_RATE_LIMIT: 'GEMINI_RATE_LIMIT',
  LLM_TIMEOUT: 'GEMINI_TIMEOUT',
};

export function registerAiProxy(app: express.Express, options: AiProxyOptions) {
  const windowState = new Map<string, { count: number; resetAt: number }>();

  app.post('/gemini', async (req, res) => {
    const now = Date.now();
    const key = req.ip || 'unknown';
    const entry = windowState.get(key);
    if (!entry || entry.resetAt <= now) {
      windowState.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    } else if (entry.count >= RATE_MAX_REQUESTS) {
      res.setHeader('Retry-After', Math.ceil((entry.resetAt - now) / 1000));
      return res.status(429).json({
        error: 'GEMINI_RATE_LIMIT',
        message: 'Too many AI requests from this client. Wait a moment and try again.',
      });
    } else {
      entry.count += 1;
    }

    const body = req.body || {};
    const systemPrompt = typeof body.systemPrompt === 'string' ? body.systemPrompt : '';
    const userPrompt = typeof body.userPrompt === 'string' ? body.userPrompt : '';
    const jsonMode = body.jsonMode === true;
    const temperature = Number.isFinite(body.temperature) ? Number(body.temperature) : 0.2;
    const maxOutputTokens = Number.isFinite(body.maxOutputTokens) ? Number(body.maxOutputTokens) : 8192;

    const combined =
      typeof body.prompt === 'string' ? body.prompt : [systemPrompt, userPrompt].filter(Boolean).join('\n\n');
    if (!combined.trim()) {
      return res.status(400).json({ error: 'BAD_REQUEST', message: 'A prompt is required.' });
    }
    if (combined.length > 400_000) {
      return res.status(413).json({ error: 'PROMPT_TOO_LARGE', message: 'Prompt exceeds the 400k character limit.' });
    }

    const ragContext = body.rag === true ? ragIndex.formatContext(combined, 3, 1400) : '';
    const finalPrompt = ragContext
      ? `RELEVANT SECURITY RULES (RAG):\n${ragContext}\n\n${combined}`
      : combined;

    const t0 = performance.now();
    try {
      const result = await generateText({ prompt: finalPrompt, jsonMode, temperature, maxOutputTokens });
      apiTelemetry.record({
        provider: result.provider,
        model: result.model,
        latencyMs: Math.round(performance.now() - t0),
        inputTokens: Math.ceil(finalPrompt.length / 4),
        outputTokens: Math.ceil(result.text.length / 4),
        status: 'ok',
      });
      return res.json({ text: result.text, model: result.model, provider: result.provider });
    } catch (err: any) {
      const described = describeLlmError(err);
      const status = STATUS_BY_CODE[described.code] || described.status || 502;
      apiTelemetry.record({
        provider: llmLabel(),
        model: 'unknown',
        latencyMs: Math.round(performance.now() - t0),
        inputTokens: Math.ceil(finalPrompt.length / 4),
        outputTokens: 0,
        status: 'error',
        errorCode: described.code,
      });
      console.warn(`[ai-proxy] model call failed: ${described.code} (${llmLabel()})`);
      return res.status(status).json({
        error: CLIENT_CODE[described.code] || described.code,
        detail: described.code,
        provider: llmLabel(),
        message: described.message,
      });
    }
  });

  app.post('/rag', (req, res) => {
    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    const topK = Math.max(1, Math.min(Number(req.body?.topK) || 3, 10));
    if (!query) {
      return res.status(400).json({ error: 'BAD_REQUEST', message: 'A query string is required.' });
    }
    const hits = ragIndex.retrieve(query, topK);
    return res.json({ query, indexedDocs: ragIndex.size, hits });
  });

  app.get('/telemetry', (_req, res) => {
    return res.json(apiTelemetry.summarize());
  });

  async function forwardToGitHub(
    apiPath: string,
    method: string,
    payload: unknown,
    res: express.Response
  ) {
    if (!options.githubToken) {
      return res.status(503).json({ error: 'GITHUB_TOKEN_MISSING', message: GITHUB_MISSING_MESSAGE });
    }
    if (typeof apiPath !== 'string' || apiPath.startsWith('/') || apiPath.includes('..') || !GITHUB_PATH_RE.test(apiPath)) {
      return res.status(400).json({ error: 'BAD_GITHUB_PATH', message: 'Unsupported GitHub API path.' });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), GITHUB_TIMEOUT_MS);
    try {
      const upstream = await fetch(`https://api.github.com/${apiPath}`, {
        method,
        headers: {
          Accept: 'application/vnd.github.v3+json',
          'User-Agent': 'GuardianAI/1.0',
          Authorization: `Bearer ${options.githubToken}`,
          ...(payload ? { 'Content-Type': 'application/json' } : {}),
        },
        body: payload ? JSON.stringify(payload) : undefined,
        redirect: 'manual',
        signal: controller.signal,
      });

      const text = await upstream.text();
      let parsed: unknown = null;
      try {
        parsed = text ? JSON.parse(text) : null;
      } catch {
        parsed = null;
      }

      if (!upstream.ok) {
        const upstreamMessage =
          (parsed && typeof parsed === 'object' && 'message' in parsed && String((parsed as any).message)) ||
          `GitHub responded with ${upstream.status}`;
        if (upstream.status === 401) {
          return res.status(502).json({
            error: 'GITHUB_INVALID_TOKEN',
            message: 'GitHub rejected the server token. Set a valid GITHUB_TOKEN in .env.local and restart the API server.',
          });
        }
        return res.status(upstream.status === 404 ? 404 : 502).json({
          error: 'GITHUB_UPSTREAM',
          status: upstream.status,
          message: upstreamMessage,
        });
      }

      res.status(upstream.status);
      const link = upstream.headers.get('link');
      if (link) res.setHeader('Link', link);
      return res.json(parsed ?? {});
    } catch (err: any) {
      const aborted = err?.name === 'AbortError';
      return res.status(aborted ? 504 : 502).json({
        error: aborted ? 'GITHUB_TIMEOUT' : 'GITHUB_UPSTREAM',
        message: aborted ? 'GitHub did not respond in time.' : 'Could not reach GitHub.',
      });
    } finally {
      clearTimeout(timer);
    }
  }

  app.get('/github', (req, res) => {
    const apiPath = typeof req.query.path === 'string' ? req.query.path : '';
    return forwardToGitHub(apiPath, 'GET', undefined, res);
  });

  // Writes (branch, file, pull request) also run under the server token so the
  // browser never needs repo-scoped credentials.
  app.post('/github', (req, res) => {
    const body = req.body || {};
    const method = String(body.method || 'POST').toUpperCase();
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      return res.status(400).json({ error: 'BAD_METHOD', message: 'Only POST, PUT, PATCH and DELETE can be proxied.' });
    }
    return forwardToGitHub(String(body.path || ''), method, body.body ?? null, res);
  });

  console.log(
    `[ai-proxy] /gemini -> ${llmLabel()} | /github (${options.githubToken ? 'token present' : 'no token'})`
  );
}
