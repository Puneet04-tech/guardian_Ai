import {
  activeProvider,
  configuredProvider,
  geminiKey,
  generateText,
  groqKey,
  groqModel,
  groqModelPool,
  groqTpm,
  isLlmConfigured,
  vertexLocation,
  vertexModel,
  vertexProject,
} from './llm.ts';
import { RULES } from '../engine/rules.ts';

/**
 * One place to see whether the server can do its job.
 *
 * It reports which keys are set, then makes a cheap call to each provider so a
 * bad key is visible before a user runs a full analysis. A `quick` report skips
 * the network calls and only shows the current configuration.
 */

interface Check {
  ok: boolean;
  status: number | null;
  message: string;
  detail?: string;
}

interface HealthReport {
  model: {
    provider: 'groq' | 'gemini' | 'vertex' | 'none';
    model: string;
    models: string[];
    tokensPerMinute: number;
    keys: { groq: boolean; gemini: boolean };
    vertex: { configured: boolean; project: string; location: string };
    check: Check;
  };
  github: { configured: boolean; check: Check };
  engine: { rules: number; serverTime: string };
  checkedAt: string;
}

const TIMEOUT_MS = 6000;

const withTimeout = async (url: string, headers: Record<string, string>): Promise<{ status: number; body: any }> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { headers, signal: controller.signal });
    const text = await response.text();
    let body: any = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    return { status: response.status, body };
  } finally {
    clearTimeout(timer);
  }
};

const checkModel = async (): Promise<Check> => {
  const provider = configuredProvider();

  if (provider === 'groq') {
    try {
      const { status, body } = await withTimeout('https://api.groq.com/openai/v1/models', {
        Authorization: `Bearer ${groqKey()}`,
      });
      if (status === 200) {
        const count = Array.isArray(body?.data) ? body.data.length : 0;
        return { ok: true, status, message: `Groq accepted the key. ${count} model(s) listed.` };
      }
      if (status === 401 || status === 403) {
        return { ok: false, status, message: 'Groq rejected GROQ_API_KEY. Paste a current key and restart the API.' };
      }
      return { ok: false, status, message: `Groq answered with ${status}.` };
    } catch (err: any) {
      return { ok: false, status: null, message: `Could not reach Groq: ${err?.message || err}` };
    }
  }

  if (provider === 'gemini') {
    try {
      const { status } = await withTimeout(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(geminiKey())}`,
        {}
      );
      if (status === 200) return { ok: true, status, message: 'Gemini accepted the key.' };
      return {
        ok: false,
        status,
        message: 'Gemini rejected GEMINI_API_KEY. Paste a current Gemini key, or set LLM_PROVIDER=vertex.',
      };
    } catch (err: any) {
      return { ok: false, status: null, message: `Could not reach Gemini: ${err?.message || err}` };
    }
  }

  if (provider === 'vertex') {
    try {
      const result = await generateText({ prompt: 'Reply with OK.', maxOutputTokens: 8, timeoutMs: TIMEOUT_MS });
      if (result.provider === 'vertex') {
        return {
          ok: true,
          status: 200,
          message: `Vertex AI answered from ${vertexProject()}/${vertexLocation()} with ${result.model}.`,
        };
      }
      return { ok: false, status: 200, message: `Vertex AI check used ${result.provider} instead of vertex.` };
    } catch (err: any) {
      return { ok: false, status: null, message: `Vertex AI check failed: ${err?.message || err}` };
    }
  }

  return {
    ok: false,
    status: null,
    message: 'No model key. Local audit still works; analysis, chat and patches need a key.',
  };
};

const checkGitHub = async (token: string): Promise<Check> => {
  if (!token) {
    return { ok: false, status: null, message: 'No GITHUB_TOKEN. Repository reads, SCA and pull requests are off.' };
  }
  try {
    const { status, body } = await withTimeout('https://api.github.com/rate_limit', {
      Accept: 'application/vnd.github.v3+json',
      'User-Agent': 'GuardianAI/1.0',
      Authorization: `Bearer ${token}`,
    });
    if (status === 200) {
      const remaining = body?.resources?.core?.remaining;
      return {
        ok: true,
        status,
        message:
          typeof remaining === 'number'
            ? `GitHub accepted the token. ${remaining} core request(s) left this hour.`
            : 'GitHub accepted the token.',
      };
    }
    if (status === 401) return { ok: false, status, message: 'GitHub rejected GITHUB_TOKEN. Create a new token and restart.' };
    if (status === 403) return { ok: false, status, message: 'GitHub refused the request. Check the token scopes (repo).' };
    return { ok: false, status, message: `GitHub answered with ${status}.` };
  } catch (err: any) {
    return { ok: false, status: null, message: `Could not reach GitHub: ${err?.message || err}` };
  }
};

let cache: { at: number; report: HealthReport } | null = null;
const TTL_MS = 20_000;

export const healthReport = async (githubToken: string, fresh = false, quick = false): Promise<HealthReport> => {
  const now = Date.now();
  if (!quick && !fresh && cache && now - cache.at < TTL_MS) return cache.report;

  const provider = configuredProvider();
  let modelCheck: Check;
  let githubCheck: Check;

  if (quick) {
    modelCheck = isLlmConfigured()
      ? { ok: true, status: null, message: 'Configured. Run a full health check to test the provider.' }
      : { ok: false, status: null, message: 'No model key. Local audit still works; analysis, chat and patches need a key.' };
    githubCheck = githubToken
      ? { ok: true, status: null, message: 'Token configured.' }
      : { ok: false, status: null, message: 'No GITHUB_TOKEN. Repository reads, SCA and pull requests are off.' };
  } else {
    [modelCheck, githubCheck] = await Promise.all([checkModel(), checkGitHub(githubToken)]);
  }

  const report: HealthReport = {
    model: {
      provider: provider ?? 'none',
      model:
        provider === 'groq'
          ? groqModel()
          : provider === 'vertex'
            ? vertexModel()
            : provider === 'gemini'
              ? 'gemini-2.5-flash'
              : 'none',
      models: provider === 'groq' ? groqModelPool() : [],
      tokensPerMinute: groqTpm(),
      keys: { groq: Boolean(groqKey()), gemini: Boolean(geminiKey()) },
      vertex: { configured: Boolean(vertexProject()), project: vertexProject(), location: vertexLocation() },
      check: modelCheck,
    },
    github: { configured: Boolean(githubToken), check: githubCheck },
    engine: { rules: RULES.length, serverTime: new Date().toISOString() },
    checkedAt: new Date().toISOString(),
  };

  if (!quick) cache = { at: now, report };
  return report;
};

export const currentProvider = () => activeProvider();
