// Small in-memory sliding-window rate limiter. Per process only — fine for
// a single backend instance; swap for a shared store (e.g. Redis) if scaled out.
export function createRateLimiter({ windowMs, max }) {
  const hits = new Map(); // key -> number[] (timestamps)

  function prune(key, now) {
    const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (list.length) hits.set(key, list);
    else hits.delete(key);
    return list;
  }

  const sweeper = setInterval(() => {
    const now = Date.now();
    for (const key of hits.keys()) prune(key, now);
  }, Math.max(windowMs, 60_000));
  sweeper.unref?.();

  return {
    /** Records a hit; returns { ok, retryAfterMs }. */
    hit(key, now = Date.now()) {
      const list = prune(key, now);
      if (list.length >= max) {
        return { ok: false, retryAfterMs: windowMs - (now - list[0]) };
      }
      list.push(now);
      hits.set(key, list);
      return { ok: true, retryAfterMs: 0 };
    },
    reset() {
      hits.clear();
    },
  };
}

// Express middleware: keyed by authenticated user if present, else IP.
export function rateLimitMiddleware(limiter, { message = 'Too many requests, please slow down' } = {}) {
  return function rateLimit(req, res, next) {
    const key = req.user?.sub || req.ip;
    const { ok, retryAfterMs } = limiter.hit(key);
    if (ok) return next();
    res.set('Retry-After', String(Math.ceil(retryAfterMs / 1000)));
    return res.status(429).json({ error: message });
  };
}
