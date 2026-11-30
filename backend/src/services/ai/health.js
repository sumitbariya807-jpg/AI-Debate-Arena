// Watches Gemini outcomes so a broken key, a retired model or an outage is
// noticed instead of silently falling back to heuristics.
//  - keeps the last 30 call outcomes
//  - status: ok | degraded | down | not_configured | unknown
//  - optional ALERT_WEBHOOK_URL (Slack/Discord/any JSON webhook) gets a
//    message when the status turns bad, at most once every 30 minutes
//  - probeModel() makes one tiny call at start-up to check key + model
const WINDOW = 30;
const ALERT_EVERY_MS = 30 * 60_000;
const outcomes = []; // { ok, kind, at }
let lastAlertAt = 0;
let lastStatus = 'unknown';
let probe = null; // { ok, kind, message, at }

export function recordAiOutcome(ok, kind = null) {
  outcomes.push({ ok, kind, at: Date.now() });
  if (outcomes.length > WINDOW) outcomes.shift();
  const h = aiHealth();
  if ((h.status === 'down' || h.status === 'degraded') && h.status !== lastStatus) maybeAlert(h);
  lastStatus = h.status;
}

export function recordProbe(result) {
  probe = { ...result, at: new Date().toISOString() };
  if (!result.ok) maybeAlert(aiHealth());
}

export function aiHealth() {
  if (!process.env.GEMINI_API_KEY) return { status: 'not_configured', message: 'GEMINI_API_KEY is not set: AI features use built-in fallbacks.', recent: 0, failureRate: null, probe };
  const recent = outcomes.length;
  const failed = outcomes.filter((o) => !o.ok);
  const lastFive = outcomes.slice(-5);
  const kinds = [...new Set(failed.map((o) => o.kind))];
  const fatal = failed.slice(-3).some((o) => o.kind === 'config' || o.kind === 'auth');
  let status = 'ok';
  let message = 'Gemini is responding normally.';
  if (probe && !probe.ok && recent === 0) {
    status = 'down';
    message = `Start-up check failed: ${probe.message}`;
  } else if (fatal || (lastFive.length >= 3 && lastFive.every((o) => !o.ok))) {
    status = 'down';
    message = `Recent Gemini calls are failing (${kinds.join(', ')}). Users are getting fallback results.`;
  } else if (recent >= 5 && failed.length / recent >= 0.4) {
    status = 'degraded';
    message = `${Math.round((failed.length / recent) * 100)}% of the last ${recent} Gemini calls failed (${kinds.join(', ')}).`;
  } else if (recent === 0 && !probe) {
    status = 'unknown';
    message = 'No Gemini calls yet.';
  }
  return { status, message, recent, failureRate: recent ? Math.round((failed.length / recent) * 100) : null, failureKinds: kinds, model: process.env.GEMINI_MODEL || null, probe };
}

async function maybeAlert(h) {
  console.error(`[ai-health] ${h.status.toUpperCase()}: ${h.message}`);
  const url = process.env.ALERT_WEBHOOK_URL;
  if (!url || Date.now() - lastAlertAt < ALERT_EVERY_MS) return;
  lastAlertAt = Date.now();
  const text = `⚠️ AI Debate Arena: Gemini is ${h.status}. ${h.message} (model: ${h.model || 'default'})`;
  try {
    // "text" for Slack, "content" for Discord
    await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, content: text }), signal: AbortSignal.timeout(5000) });
  } catch (err) {
    console.error('[ai-health] alert webhook failed:', err?.name || err?.message);
  }
}

/** Test hook */
export function _resetAiHealth() {
  outcomes.length = 0;
  lastAlertAt = 0;
  lastStatus = 'unknown';
  probe = null;
}
