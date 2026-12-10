/* Plan advisor for the website helper chat. The browser sends the conversation and what it already knows; the engine in api/_advisor.js
   asks Gemini and checks the answer against the real catalog before it goes back. Same key as api/chat.js.
   Optional: ADVISE_DAILY_CAP (default 400 advisor turns a day), GEMINI_MODEL.
   If anything fails it returns {ok:false} and the page falls back to its fixed quick questions. */
const adv = require('./_advisor.js');
const ipHits = new Map();
let day = { d: '', n: 0 };

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store');
  const send = (code, obj) => res.status(code).send(JSON.stringify(obj));
  if (req.method !== 'POST') return send(405, { ok: false, reason: 'post_only' });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return send(200, { ok: false, reason: 'not_configured' });
  let body = req.body; if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  if (!adv.cleanMessages(body && body.messages)) return send(400, { ok: false, reason: 'bad_request' });

  const ip = String((req.headers && (req.headers['x-forwarded-for'] || req.headers['x-real-ip'])) || 'x').split(',')[0].trim();
  const now = Date.now(), h = ipHits.get(ip) || { n: 0, t: now };
  if (now - h.t > 600000) { h.n = 0; h.t = now; }
  h.n++; ipHits.set(ip, h); if (ipHits.size > 2000) ipHits.clear();
  if (h.n > 30) return send(429, { ok: false, reason: 'slow_down' });
  const today = new Date().toISOString().slice(0, 10);
  if (day.d !== today) day = { d: today, n: 0 };
  if (day.n >= (+process.env.ADVISE_DAILY_CAP || 400)) return send(200, { ok: false, reason: 'daily_cap' });

  const r = await adv.run({ key, messages: body.messages, known: body.known, asked: body.asked, ms: 9000 });
  if (r.ok) day.n++;
  return send(200, r);
};
