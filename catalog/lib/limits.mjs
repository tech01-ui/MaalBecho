// In-memory sliding-window rate limits (one process, so a Map is enough).
import crypto from 'node:crypto';

export function limiter({ windowMs, max }) {
  const hits = new Map();
  const live = key => (hits.get(key) || []).filter(t => Date.now() - t < windowMs);
  const t = setInterval(() => { for (const [k] of hits) { const l = live(k); if (l.length) hits.set(k, l); else hits.delete(k); } }, Math.max(windowMs, 60000));
  t.unref();
  return {
    /** Records one attempt. True when the key is over the limit (this attempt included). */
    hit(key) { const l = live(key); l.push(Date.now()); hits.set(key, l); return l.length > max; },
    /** True when the key has already used up its attempts (does not record). */
    blocked(key) { return live(key).length >= max; },
    clear(key) { hits.delete(key); },
    reset() { hits.clear(); },
  };
}

export const ipOf = req => req.ip || req.socket?.remoteAddress || 'unknown';
// IPs are stored only as a salted daily hash (enough to spot abuse, not to track people).
export const ipHash = (req, secret) => crypto.createHmac('sha256', secret).update(new Date().toISOString().slice(0, 10) + ipOf(req)).digest('hex').slice(0, 16);
