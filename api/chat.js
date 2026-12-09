/* Chat assistant for the site. The browser sends the recent messages; this function adds the site knowledge and asks Gemini.
   The API key stays here on the server (Vercel environment variable GEMINI_API_KEY). It is never sent to the browser.
   Optional environment variables: GEMINI_MODEL (default gemini-3.5-flash-lite), CHAT_DAILY_CAP (default 250 answers a day).
   If anything fails it returns {reply:null} and the page falls back to its built-in answers. */
const KB = require('./_kb.js');
const MODELS = () => [process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
const ipHits = new Map(), cache = new Map();
let day = { d: '', n: 0 };

function clean(messages) {
  if (!Array.isArray(messages)) return null;
  const out = [];
  for (const m of messages.slice(-8)) {
    if (!m || (m.role !== 'user' && m.role !== 'bot') || typeof m.text !== 'string') continue;
    const text = m.text.replace(/\s+/g, ' ').trim().slice(0, 400);
    if (!text) continue;
    const role = m.role === 'bot' ? 'model' : 'user';
    if (out.length && out[out.length - 1].role === role) out[out.length - 1].parts[0].text += ' ' + text;
    else out.push({ role, parts: [{ text }] });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out.length && out[out.length - 1].role === 'user' ? out : null;
}

async function ask(model, key, contents) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 4500);
  try {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
      method: 'POST', signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: KB.system }] }, contents, generationConfig: { temperature: 0.3, maxOutputTokens: 800 } })
    });
    if (!r.ok) {
      /* Why Google said no (wrong key, unknown model, quota...). Shown only in Vercel's runtime logs, never to visitors. The key is never logged. */
      const why = await r.text().then(t => t.slice(0, 300)).catch(() => '');
      console.error('chat: Gemini', model, 'HTTP', r.status, why);
      return { ok: false, status: r.status };
    }
    const j = await r.json().catch(() => null);
    const parts = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts;
    const text = parts ? parts.map(p => p.text || '').join('').trim() : '';
    if (!text) console.error('chat: Gemini', model, 'sent no text, finishReason:', j && j.candidates && j.candidates[0] && j.candidates[0].finishReason, 'blockReason:', j && j.promptFeedback && j.promptFeedback.blockReason);
    return text ? { ok: true, text } : { ok: false, status: 200 };
  } catch (e) { console.error('chat: Gemini', model, 'request failed:', e && e.name); return { ok: false, status: 0 }; } finally { clearTimeout(timer); }
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store');
  const send = (code, obj) => res.status(code).send(JSON.stringify(obj));
  if (req.method !== 'POST') return send(405, { error: 'POST only' });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return send(200, { reply: null, reason: 'not_configured' });
  let body = req.body; if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  const contents = clean(body && body.messages);
  if (!contents) return send(400, { reply: null, reason: 'bad_request' });

  const ip = String((req.headers && (req.headers['x-forwarded-for'] || req.headers['x-real-ip'])) || 'x').split(',')[0].trim();
  const now = Date.now(), h = ipHits.get(ip) || { n: 0, t: now };
  if (now - h.t > 600000) { h.n = 0; h.t = now; }
  h.n++; ipHits.set(ip, h); if (ipHits.size > 2000) ipHits.clear();
  if (h.n > 20) return send(429, { reply: null, reason: 'slow_down' });

  const solo = contents.length === 1, ck = solo ? contents[0].parts[0].text.toLowerCase().replace(/[^a-z0-9\u1200-\u137f ]/g, '').trim() : '';
  if (solo && cache.has(ck) && now - cache.get(ck).t < 6 * 3600000) return send(200, { reply: cache.get(ck).reply, cached: true });

  const today = new Date().toISOString().slice(0, 10);
  if (day.d !== today) day = { d: today, n: 0 };
  if (day.n >= (+process.env.CHAT_DAILY_CAP || 250)) return send(200, { reply: null, reason: 'daily_cap' });

  for (const model of MODELS()) {
    const r = await ask(model, key, contents);
    if (r.ok) {
      day.n++;
      const reply = r.text.replace(/[*#`_]{1,3}/g, '').replace(/\s+\n/g, '\n').trim().slice(0, 900);
      if (solo) { cache.set(ck, { t: now, reply }); if (cache.size > 200) cache.delete(cache.keys().next().value); }
      return send(200, { reply });
    }
    if (![0, 200, 404, 429, 500, 502, 503, 504].includes(r.status)) break;   /* a bad key or request will not improve with another model */
  }
  return send(200, { reply: null, reason: 'unavailable' });
};
