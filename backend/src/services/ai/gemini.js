import { recordAiOutcome } from './health.js';
// Thin Gemini client: model from env, per-attempt timeout, retry with
// backoff for transient failures, and errors classified into a small set
// of kinds so callers can decide what to do (and so logs are meaningful).
//
// Uses the already-installed @google/generative-ai SDK. Moving to Google's
// newer GenAI SDK is a separate, deliberate dependency change.
import { GoogleGenerativeAI } from '@google/generative-ai';

// gemini-1.5-* models are retired. Override with GEMINI_MODEL in .env.
export const DEFAULT_GEMINI_MODEL = 'gemini-3.1-flash-lite';

const RETRYABLE = new Set(['rate_limited', 'unavailable', 'timeout']);

export class AiError extends Error {
  constructor(kind, message, { status, cause } = {}) {
    super(message);
    this.name = 'AiError';
    this.kind = kind; // not_configured | config | auth | rate_limited | unavailable | timeout | blocked | empty | unknown
    this.status = status;
    this.retryable = RETRYABLE.has(kind);
    if (cause) this.cause = cause;
  }
}

// In-memory counters (reset on restart) — groundwork for admin AI monitoring.
const stats = { calls: 0, successes: 0, failures: {}, lastErrorAt: null, lastErrorKind: null };
export function getAiStats() {
  return { ...stats, failures: { ...stats.failures } };
}
function recordFailure(kind) {
  stats.failures[kind] = (stats.failures[kind] || 0) + 1;
  stats.lastErrorAt = new Date().toISOString();
  stats.lastErrorKind = kind;
}

export function geminiConfig() {
  return {
    apiKey: process.env.GEMINI_API_KEY || '',
    model: process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
    timeoutMs: Number(process.env.GEMINI_TIMEOUT_MS) || 20000,
    maxRetries: Number.isInteger(Number(process.env.GEMINI_MAX_RETRIES)) && process.env.GEMINI_MAX_RETRIES !== ''
      ? Number(process.env.GEMINI_MAX_RETRIES)
      : 2,
  };
}

export function isGeminiConfigured() {
  return Boolean(geminiConfig().apiKey);
}

export function classifyGeminiError(err, { timedOut = false } = {}) {
  if (err instanceof AiError) return err;
  if (timedOut) return new AiError('timeout', 'Gemini request timed out', { cause: err });

  const status = typeof err?.status === 'number' ? err.status : undefined;
  if (status === 429) return new AiError('rate_limited', 'Gemini quota or rate limit hit', { status, cause: err });
  if (status === 401 || status === 403) return new AiError('auth', 'Gemini API key rejected', { status, cause: err });
  if (status === 400 || status === 404) {
    return new AiError('config', 'Gemini rejected the request (check GEMINI_MODEL / request params)', { status, cause: err });
  }
  if (status && status >= 500) return new AiError('unavailable', 'Gemini service error', { status, cause: err });

  // Blocked by safety filters / bad finish reason (thrown by response.text())
  if (err?.name === 'GoogleGenerativeAIResponseError') {
    return new AiError('blocked', 'Gemini blocked or truncated the response', { cause: err });
  }
  // fetch/network failures surface without an HTTP status
  const msg = String(err?.message || '');
  if (/fetch failed|ECONNRESET|ENOTFOUND|ETIMEDOUT|EAI_AGAIN|network/i.test(msg)) {
    return new AiError('unavailable', 'Network error reaching Gemini', { cause: err });
  }
  return new AiError('unknown', 'Unexpected Gemini error', { cause: err });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function attempt({ client, config, prompt, systemInstruction, generationConfig }) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, config.timeoutMs);

  try {
    const model = client.getGenerativeModel({ model: config.model, systemInstruction, generationConfig });
    const result = await model.generateContent(prompt, { signal: controller.signal });
    const text = result?.response?.text?.();
    if (typeof text !== 'string' || !text.trim()) throw new AiError('empty', 'Gemini returned an empty response');
    return text.trim();
  } catch (err) {
    throw classifyGeminiError(err, { timedOut });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Generate text with Gemini. Throws AiError on failure (after retries).
 * @param {{prompt: string, systemInstruction?: string, generationConfig?: object, _client?: object}} opts
 */
export async function generateText({ prompt, systemInstruction, generationConfig, _client } = {}) {
  const config = geminiConfig();
  if (!config.apiKey && !_client) {
    recordFailure('not_configured');
    throw new AiError('not_configured', 'GEMINI_API_KEY is not set');
  }
  const client = _client || new GoogleGenerativeAI(config.apiKey);

  let lastError;
  for (let i = 0; i <= config.maxRetries; i++) {
    stats.calls++;
    try {
      const text = await attempt({ client, config, prompt, systemInstruction, generationConfig });
      stats.successes++;
      recordAiOutcome(true);
      return { text, model: config.model };
    } catch (err) {
      lastError = err;
      recordFailure(err.kind);
      if (!err.retryable || i === config.maxRetries) break;
      // 0.5s, 1s, 2s … plus jitter; longer base wait when rate limited
      const base = err.kind === 'rate_limited' ? 1500 : 500;
      await sleep(base * 2 ** i + Math.floor(Math.random() * 250));
    }
  }
  recordAiOutcome(false, lastError?.kind || 'unknown');
  throw lastError;
}

/** One tiny call to check the key and model at start-up (no retries). */
export async function probeModel() {
  const config = geminiConfig();
  if (!config.apiKey) return { ok: false, kind: 'not_configured', message: 'GEMINI_API_KEY is not set' };
  try {
    await attempt({ client: new GoogleGenerativeAI(config.apiKey), config: { ...config, timeoutMs: Math.max(config.timeoutMs, 30000) }, prompt: 'Reply with OK.' });
    return { ok: true, kind: null, message: `Model ${config.model} answered.` };
  } catch (err) {
    const hint = err.kind === 'config' ? ` Model "${config.model}" may be retired or misspelled; set GEMINI_MODEL.` : err.kind === 'auth' ? ' Check GEMINI_API_KEY.' : '';
    return { ok: false, kind: err.kind, message: `${err.message}.${hint}` };
  }
}
