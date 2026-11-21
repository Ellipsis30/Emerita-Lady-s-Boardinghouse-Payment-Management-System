// Sliding-window rate limiter for export/download endpoints.
// Keyed by signed-in account (landlady or tenant) and action; falls back to IP
// for unauthenticated requests. Runs after auth middleware so req.landlady or
// req.tenant is available when the caller is logged in.
const { MAX_REQUESTS, WINDOW_SECONDS, ACTIONS } = require('../config/exportLimits');

// shortcut: in-memory buckets reset on server restart and are not shared
// across multiple server instances; move to Redis if the app is clustered.
const buckets = new Map();
let lastSweep = 0;

function actorKey(req) {
  if (req.landlady && req.landlady.id) return `user:${req.landlady.id}`;
  if (req.tenant && req.tenant.id) return `user:${req.tenant.id}`;
  return `ip:${req.ip || req.socket?.remoteAddress || 'unknown'}`;
}

function sweep(now, windowMs) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, hits] of buckets) {
    const live = hits.filter((time) => now - time < windowMs);
    if (live.length) buckets.set(key, live);
    else buckets.delete(key);
  }
}

module.exports = function exportRateLimit(action) {
  const limits = ACTIONS[action] || {};
  const max = Number(limits.max) > 0 ? limits.max : MAX_REQUESTS;
  const windowSeconds = Number(limits.window) > 0 ? limits.window : WINDOW_SECONDS;
  const windowMs = windowSeconds * 1000;

  return (req, res, next) => {
    const now = Date.now();
    const windowStart = now - windowMs;
    const key = `${action}:${actorKey(req)}`;

    sweep(now, windowMs);

    const hits = (buckets.get(key) || []).filter((time) => time > windowStart);
    if (hits.length >= max) {
      const retryAfter = Math.max(1, Math.ceil((hits[0] + windowMs - now) / 1000));
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({
        message: `Too many requests. Try again in ${retryAfter}s.`,
        retryAfter,
      });
    }

    hits.push(now);
    buckets.set(key, hits);
    return next();
  };
};
