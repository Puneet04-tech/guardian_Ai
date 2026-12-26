import { GoogleGenAI } from '@google/genai';

/**
 * One place for model calls.
 *
 * Groq is the primary and recommended provider when GROQ_API_KEY is present:
 * it speaks the OpenAI chat completions format, which keeps the request shape
 * small and portable. Google models are optional. GEMINI_API_KEY works as a
 * fallback so existing deployments keep working. Vertex AI mode is supported
 * when opted in: set LLM_PROVIDER=vertex (or USE_VERTEX_AI=true) with
 * GOOGLE_VERTEX_PROJECT and Application Default Credentials, and @google/genai
 * calls Vertex directly. With auto (the default), Groq is chosen first.
 * Callers only see `generateText`, so the client never learns which provider
 * answered.
 */

export type LlmProvider = 'groq' | 'gemini' | 'vertex';

export interface GenerateOptions {
  systemPrompt?: string;
  userPrompt?: string;
  /** Full prompt, used when the caller already joined the parts. */
  prompt?: string;
  jsonMode?: boolean;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
}

export interface LlmResult {
  text: string;
  model: string;
  provider: LlmProvider;
}

export class LlmError extends Error {
  code: string;
  status: number;
  provider: LlmProvider;

  constructor(provider: LlmProvider, code: string, status: number, message: string) {
    super(message);
    this.name = 'LlmError';
    this.provider = provider;
    this.code = code;
    this.status = status;
  }
}

const GROQ_URL = `${(process.env.GROQ_BASE_URL || 'https://api.groq.com').replace(/\/+$/, '')}/openai/v1/chat/completions`;
export const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-120b';
const GEMINI_MODEL = 'gemini-2.5-flash';
const DEFAULT_TIMEOUT_MS = 60_000;
const JSON_INSTRUCTION = 'IMPORTANT: Respond with ONLY valid JSON. No additional text or markdown.';

// Example values from .env.example must not count as real configuration.
const PLACEHOLDER = /^(your[_-]|changeme|<|example)/i;
const realValue = (value: string | undefined) => {
  const text = (value || '').trim();
  return text && !PLACEHOLDER.test(text) ? text : '';
};

export const groqKey = () => realValue(process.env.GROQ_API_KEY);
export const geminiKey = () => realValue(process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY);
export const groqModel = () => (process.env.GROQ_MODEL || DEFAULT_GROQ_MODEL).trim();

export const vertexProject = () =>
  realValue(
    process.env.GOOGLE_VERTEX_PROJECT ||
      process.env.VERTEX_PROJECT_ID ||
      process.env.VITE_VERTEX_PROJECT_ID ||
      process.env.GOOGLE_CLOUD_PROJECT ||
      process.env.GCLOUD_PROJECT
  );
export const vertexLocation = () =>
  realValue(process.env.GOOGLE_VERTEX_LOCATION || process.env.VERTEX_LOCATION || process.env.VITE_VERTEX_LOCATION) ||
  'us-central1';
export const vertexModel = () => (process.env.VERTEX_MODEL || GEMINI_MODEL).trim();

export const providerPreference = () => (process.env.LLM_PROVIDER || '').trim().toLowerCase();
const vertexOptIn = () =>
  providerPreference() === 'vertex' || ['1', 'true', 'yes'].includes(String(process.env.USE_VERTEX_AI || '').toLowerCase());
export const vertexConfigured = () => Boolean(vertexProject()) && vertexOptIn();

/** Provider that will answer the next call, or null when nothing is configured. */
export const configuredProvider = (): LlmProvider | null => {
  const pref = providerPreference();
  if (pref === 'vertex' && vertexProject()) return 'vertex';
  if (pref === 'gemini' && geminiKey()) return 'gemini';
  if (pref === 'groq' && groqKey()) return 'groq';
  if (groqKey()) return 'groq';
  if (geminiKey()) return 'gemini';
  if (vertexConfigured()) return 'vertex';
  return null;
};
export const activeProvider = (): LlmProvider => configuredProvider() ?? 'gemini';
export const isLlmConfigured = () => configuredProvider() !== null;

export const llmLabel = () => {
  const provider = configuredProvider();
  if (provider === 'groq') {
    const pool = groqModelPool();
    return pool.length > 1 ? `groq · ${pool[0]} +${pool.length - 1} fallback` : `groq · ${pool[0]}`;
  }
  if (provider === 'gemini') return `gemini · ${GEMINI_MODEL}`;
  if (provider === 'vertex') return `vertex · ${vertexModel()} · ${vertexProject()}/${vertexLocation()}`;
  return 'no model key';
};

/**
 * Groq counts input plus output against a tokens-per-minute cap. The free plan
 * gives 8,000; a Developer plan gives 250,000. GROQ_TPM lets the server match
 * the plan so one request always fits the minute it runs in.
 */
export const groqTpm = () => {
  const value = Number(process.env.GROQ_TPM);
  return Number.isFinite(value) && value >= 1000 ? Math.round(value) : 8000;
};

export const estimateTokens = (chars: number) => Math.ceil(Math.max(0, chars) / 4);

/** Output tokens that still fit the minute budget after the input is counted. */
export const outputBudget = (promptChars: number, desired: number) => {
  const tpm = groqTpm();
  const input = estimateTokens(promptChars);
  const available = tpm - input - 200;
  return {
    tpm,
    input,
    maxTokens: available < 256 ? 0 : Math.min(clampTokens(desired, 8192), available),
  };
};

const clampTokens = (value: number | undefined, fallback: number) => {
  const n = Number.isFinite(value) ? Number(value) : fallback;
  return Math.min(Math.max(Math.round(n), 256), 32_768);
};

const buildPrompt = (options: GenerateOptions) => {
  const combined =
    typeof options.prompt === 'string'
      ? options.prompt
      : [options.systemPrompt, options.userPrompt].filter(Boolean).join('\n\n');
  return options.jsonMode ? `${combined}\n\n${JSON_INSTRUCTION}` : combined;
};

let googleClient: GoogleGenAI | null = null;
let googleClientKey = '';

const googleClientFor = (provider: 'gemini' | 'vertex'): GoogleGenAI | null => {
  const cacheKey =
    provider === 'vertex' ? `vertex:${vertexProject()}:${vertexLocation()}` : `gemini:${geminiKey()}`;
  if (googleClientKey !== cacheKey) {
    if (provider === 'vertex') {
      googleClient = vertexProject()
        ? new GoogleGenAI({ vertexai: true, project: vertexProject(), location: vertexLocation() })
        : null;
    } else {
      googleClient = geminiKey() ? new GoogleGenAI({ apiKey: geminiKey() }) : null;
    }
    googleClientKey = cacheKey;
  }
  return googleClient;
};

export const GROQ_FALLBACK_MODELS = ['openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];

/**
 * Models to call, first choice first. Groq limits each model on its own, so a
 * pool of three free models gives three times the tokens per minute.
 */
export const groqModelPool = (): string[] => {
  const configured = (process.env.GROQ_MODELS || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  const list = configured.length > 0 ? configured : [groqModel(), DEFAULT_GROQ_MODEL, ...GROQ_FALLBACK_MODELS];
  return [...new Set(list)];
};

type ModelState = { minuteStart: number; tokens: number; cooldownUntil: number };
const modelStates = new Map<string, ModelState>();

const stateFor = (model: string): ModelState => {
  const now = Date.now();
  let state = modelStates.get(model);
  if (!state) state = { minuteStart: now, tokens: 0, cooldownUntil: 0 };
  if (now - state.minuteStart >= 60_000) {
    state.minuteStart = now;
    state.tokens = 0;
  }
  modelStates.set(model, state);
  return state;
};

const freeAt = (state: ModelState) => Math.max(state.cooldownUntil, state.minuteStart + 60_000);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));

/** One request to one model. A 429 marks that model as cooling down. */
const requestGroq = async (
  model: string,
  prompt: string,
  options: GenerateOptions,
  maxTokens: number
): Promise<string> => {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(GROQ_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${groqKey()}`,
        'Content-Type': 'application/json',
        'User-Agent': 'GuardianAI/1.0',
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: prompt }],
        temperature: Number.isFinite(options.temperature) ? Number(options.temperature) : 0.2,
        max_tokens: maxTokens,
        ...(options.jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: controller.signal,
    });

    const raw = await response.text();
    let body: any = null;
    try {
      body = raw ? JSON.parse(raw) : null;
    } catch {
      body = null;
    }

    if (!response.ok) {
      const detail = String(body?.error?.message || body?.message || raw || 'Groq request failed');
      if (response.status === 401 || response.status === 403) {
        throw new LlmError(
          'groq',
          'LLM_INVALID_KEY',
          502,
          'Groq rejected the server API key. Set a valid GROQ_API_KEY in .env.local and restart the API server.'
        );
      }
      if (response.status === 429) {
        const retryAfter = Number(response.headers.get('retry-after'));
        const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 60) : 20;
        stateFor(model).cooldownUntil = Date.now() + wait * 1000;
        throw new LlmError('groq', 'LLM_RATE_LIMIT', 429, `${model} is rate limited for ${wait}s.`);
      }
      if (response.status === 404 || /model.*(not found|does not exist|decommissioned)/i.test(detail)) {
        throw new LlmError('groq', 'LLM_BAD_MODEL', 502, `Groq does not serve the model "${model}".`);
      }
      if (response.status === 413) {
        throw new LlmError('groq', 'LLM_PROMPT_TOO_LARGE', 413, 'The prompt is too large for this Groq model.');
      }
      throw new LlmError('groq', 'LLM_UPSTREAM', 502, detail.length > 300 ? `${detail.slice(0, 300)}…` : detail);
    }

    const text = body?.choices?.[0]?.message?.content;
    if (typeof text !== 'string' || text.trim() === '') {
      throw new LlmError('groq', 'LLM_EMPTY', 502, 'Groq returned an empty answer. Try again or lower the prompt size.');
    }
    return text;
  } catch (err: any) {
    if (err instanceof LlmError) throw err;
    if (err?.name === 'AbortError') {
      throw new LlmError('groq', 'LLM_TIMEOUT', 504, 'Groq did not answer in time. Retry with a smaller prompt.');
    }
    throw new LlmError('groq', 'LLM_NETWORK', 502, `Could not reach Groq: ${err?.message || err}`);
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Send one prompt. The pool is tried in order and each model keeps its own
 * minute budget, so a busy model does not stop the request. When every model is
 * out of budget, the call waits once for the earliest free minute.
 */
const callGroq = async (prompt: string, options: GenerateOptions): Promise<LlmResult> => {
  const pool = groqModelPool();
  const promptTokens = estimateTokens(prompt.length);
  const desired = clampTokens(options.maxOutputTokens, 8192);
  const tpm = groqTpm();

  if (tpm - promptTokens - 200 < 256) {
    throw new LlmError(
      'groq',
      'LLM_PROMPT_TOO_LARGE',
      413,
      `This prompt is about ${promptTokens} tokens, but one model gets ${tpm} tokens per minute. Send fewer files, or set GROQ_TPM to your plan value.`
    );
  }

  const tried: string[] = [];

  for (let pass = 0; pass < 2; pass += 1) {
    for (const model of pool) {
      const state = stateFor(model);
      const now = Date.now();

      if (state.cooldownUntil > now) {
        tried.push(`${model}: cooling down`);
        continue;
      }
      if (state.tokens + promptTokens + 256 > tpm) {
        tried.push(`${model}: minute budget used`);
        continue;
      }

      const maxTokens = Math.min(desired, tpm - promptTokens - 200);
      try {
        const text = await requestGroq(model, prompt, options, maxTokens);
        state.tokens += promptTokens + estimateTokens(text.length);
        if (model !== pool[0]) console.log(`[llm] answered by fallback model ${model}`);
        return { text, model, provider: 'groq' };
      } catch (err: any) {
        if (!(err instanceof LlmError)) throw err;
        const fatal = ['LLM_INVALID_KEY', 'LLM_TIMEOUT', 'LLM_NETWORK', 'LLM_EMPTY', 'LLM_PROMPT_TOO_LARGE'];
        if (fatal.includes(err.code)) throw err;
        tried.push(`${model}: ${err.message}`);
      }
    }

    if (pass === 0) {
      const soonest = Math.min(...pool.map((model) => freeAt(stateFor(model))));
      const waitMs = soonest - Date.now();
      if (waitMs > 15_000) break;
      if (waitMs > 0) {
        console.warn(`[llm] all ${pool.length} model(s) busy; waiting ${Math.ceil(waitMs / 1000)}s`);
        await sleep(waitMs);
      }
    }
  }

  throw new LlmError(
    'groq',
    'LLM_RATE_LIMIT',
    429,
    `Groq is rate limited on every model in the pool (${pool.join(', ')}). Add a model with GROQ_MODELS, or retry in a minute. Last tries: ${tried.slice(-3).join(' | ')}`
  );
};

const callGoogle = async (
  prompt: string,
  options: GenerateOptions,
  provider: 'gemini' | 'vertex'
): Promise<LlmResult> => {
  const client = googleClientFor(provider);
  const model = provider === 'vertex' ? vertexModel() : GEMINI_MODEL;
  if (!client) {
    throw new LlmError(
      provider,
      'LLM_KEY_MISSING',
      503,
      provider === 'vertex'
        ? 'Vertex AI is not configured. Set GOOGLE_VERTEX_PROJECT in .env.local and run gcloud auth application-default login.'
        : 'No model key is configured. Set GEMINI_API_KEY in .env.local and restart the API server.'
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  try {
    const response = await client.models.generateContent({
      model,
      contents: prompt,
      config: {
        temperature: Number.isFinite(options.temperature) ? Number(options.temperature) : 0.2,
        maxOutputTokens: clampTokens(options.maxOutputTokens, 8192),
        abortSignal: controller.signal,
      },
    });
    const text = response.text || '';
    if (!text.trim()) {
      throw new LlmError(provider, 'LLM_EMPTY', 502, `${provider === 'vertex' ? 'Vertex AI' : 'Gemini'} returned an empty answer. Try again.`);
    }
    return { text, model, provider };
  } catch (err: any) {
    if (err instanceof LlmError) throw err;
    if (err?.name === 'AbortError') {
      throw new LlmError(provider, 'LLM_TIMEOUT', 504, `${provider === 'vertex' ? 'Vertex AI' : 'Gemini'} did not answer in time. Retry with a smaller prompt.`);
    }
    const raw = String(err?.message || err || 'Google model request failed');
    if (/API_KEY_INVALID|API key not valid|API key expired/i.test(raw)) {
      throw new LlmError(
        'gemini',
        'LLM_INVALID_KEY',
        502,
        'Gemini rejected the server API key. Set a valid GEMINI_API_KEY in .env.local and restart the API server.'
      );
    }
    if (provider === 'vertex' && /could not load the default credentials|default credentials|invalid_grant|permission_denied|403/i.test(raw)) {
      throw new LlmError(
        'vertex',
        'LLM_INVALID_KEY',
        502,
        'Vertex AI could not authenticate. Run gcloud auth application-default login, check the project id and the Vertex AI User role.'
      );
    }
    if (/429|rate limit|quota|RESOURCE_EXHAUSTED/i.test(raw)) {
      throw new LlmError(provider, 'LLM_RATE_LIMIT', 429, `${provider === 'vertex' ? 'Vertex AI' : 'Gemini'} rate limit or quota reached. Retry in a minute.`);
    }
    throw new LlmError(provider, 'LLM_UPSTREAM', 502, raw.length > 300 ? `${raw.slice(0, 300)}…` : raw);
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Generate text with the configured provider.
 * Throws LlmError with a stable `code` so the HTTP layer can map it.
 */
export const generateText = async (options: GenerateOptions): Promise<LlmResult> => {
  const prompt = buildPrompt(options);
  if (!prompt.trim()) {
    throw new LlmError(activeProvider(), 'LLM_EMPTY_PROMPT', 400, 'A prompt is required.');
  }
  const provider = configuredProvider();
  if (!provider) {
    throw new LlmError(
      activeProvider(),
      'LLM_KEY_MISSING',
      503,
      'No model key is configured. Set GROQ_API_KEY, GEMINI_API_KEY or Vertex AI env vars in .env.local and restart the API server.'
    );
  }
  if (provider === 'groq') return callGroq(prompt, options);
  return callGoogle(prompt, options, provider);
};

export const describeLlmError = (err: any): { status: number; code: string; message: string } => {
  if (err instanceof LlmError) {
    return { status: err.status, code: err.code, message: err.message };
  }
  const raw = String(err?.message || err || 'Model request failed');
  return { status: 502, code: 'LLM_UPSTREAM', message: raw.length > 300 ? `${raw.slice(0, 300)}…` : raw };
};
