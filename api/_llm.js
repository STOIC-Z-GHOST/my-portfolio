/* AI providers for the Telegram bot. Groq goes first, so the bot has its own free allowance and does not use up the website helper's Gemini one;
   Gemini is the backup. Which providers run is set by TELEGRAM_AI (default "groq,gemini"); a provider without its key is skipped.
   Groq models (set them in Vercel if Groq renames them): GROQ_CHAT_MODEL (default openai/gpt-oss-20b) answers questions,
   GROQ_ADVISOR_MODEL (default openai/gpt-oss-120b) runs the plan advisor. Groq counts requests per model, so two models give two allowances.
   After a 429 from Groq the bot skips Groq for a minute and uses Gemini. The leading underscore keeps this file private. */
const GROQ = 'https://api.groq.com/openai/v1/chat/completions';
const GEM = 'https://generativelanguage.googleapis.com/v1beta/models/';
let groqCool = 0;

const order = () => (process.env.TELEGRAM_AI || 'groq,gemini').split(',').map(s => s.trim().toLowerCase())
  .filter((p, i, a) => a.indexOf(p) === i && ((p === 'groq' && process.env.GROQ_API_KEY) || (p === 'gemini' && process.env.GEMINI_API_KEY)));
const groqModel = kind => kind === 'advise' ? (process.env.GROQ_ADVISOR_MODEL || 'openai/gpt-oss-120b') : (process.env.GROQ_CHAT_MODEL || 'openai/gpt-oss-20b');
const gemModels = () => [process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];

async function groqCall(kind, system, contents, json, ms) {
  const model = groqModel(kind);
  const messages = [{ role: 'system', content: system }].concat(contents.map(c => ({ role: c.role === 'model' ? 'assistant' : 'user', content: c.parts[0].text })));
  const base = { model, messages, temperature: json ? 0.3 : 0.5, max_completion_tokens: json ? 1400 : 800 };
  const full = Object.assign({}, base, { reasoning_effort: 'low', include_reasoning: false }, json ? { response_format: { type: 'json_object' } } : {});
  let last = { ok: false, status: 0 };
  for (const body of [full, base]) {   /* if Groq rejects the extra options for this model, try once more without them */
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(GROQ, { method: 'POST', signal: ctl.signal, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + process.env.GROQ_API_KEY }, body: JSON.stringify(body) });
      if (r.status === 429) { groqCool = Date.now() + 60000; console.error('telegram ai: Groq', model, 'HTTP 429, skipping Groq for a minute'); return { ok: false, status: 429 }; }
      if (!r.ok) {
        const why = await r.text().then(t => t.slice(0, 300)).catch(() => '');
        console.error('telegram ai: Groq', model, 'HTTP', r.status, why);
        last = { ok: false, status: r.status };
        if (r.status === 400) continue;
        return last;
      }
      const j = await r.json().catch(() => null), ch = j && j.choices && j.choices[0];
      const text = ch && ch.message && typeof ch.message.content === 'string' ? ch.message.content.trim() : '';
      if (!text) { console.error('telegram ai: Groq', model, 'sent no text, finish_reason:', ch && ch.finish_reason); return { ok: false, status: 200 }; }
      return { ok: true, text, provider: 'groq', model };
    } catch (e) { console.error('telegram ai: Groq', model, 'request failed:', e && e.name); return { ok: false, status: 0 }; } finally { clearTimeout(timer); }
  }
  return last;
}

async function geminiCall(system, contents, json, ms) {
  let last = { ok: false, status: 0 };
  const deadline = Date.now() + ms;
  for (const model of gemModels()) {
    const left = deadline - Date.now(); if (left < 1200) break;
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), left);
    try {
      const r = await fetch(GEM + model + ':generateContent', { method: 'POST', signal: ctl.signal, headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: Object.assign({ temperature: json ? 0.3 : 0.5, maxOutputTokens: json ? 900 : 700 }, json ? { responseMimeType: 'application/json' } : {}) }) });
      if (!r.ok) { const why = await r.text().then(t => t.slice(0, 200)).catch(() => ''); console.error('telegram ai: Gemini', model, 'HTTP', r.status, why); last = { ok: false, status: r.status }; if ([404, 429, 500, 502, 503, 504].includes(r.status)) continue; return last; }
      const j = await r.json().catch(() => null), parts = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts;
      const text = parts ? parts.map(p => p.text || '').join('').trim() : '';
      if (text) return { ok: true, text, provider: 'gemini', model };
      last = { ok: false, status: 200 };
    } catch (e) { console.error('telegram ai: Gemini', model, 'request failed:', e && e.name); last = { ok: false, status: 0 }; } finally { clearTimeout(timer); }
  }
  return last;
}

/* kind "chat" answers in plain text, kind "advise" returns JSON for the plan advisor. contents use the Gemini shape: [{role:'user'|'model', parts:[{text}]}] */
async function complete(kind, system, contents, ms) {
  const json = kind === 'advise', deadline = Date.now() + (ms || 6000);
  let last = { ok: false, status: 0 };
  for (const p of order()) {
    const left = deadline - Date.now(); if (left < 1200) break;
    if (p === 'groq') { if (Date.now() < groqCool) continue; last = await groqCall(kind, system, contents, json, Math.min(left, 5500)); }
    else last = await geminiCall(system, contents, json, Math.min(left, 5500));
    if (last.ok) return last;
  }
  return last.ok ? last : { ok: false, status: last.status || 0 };
}
const makeComplete = kind => (system, contents, ms) => complete(kind, system, contents, ms);
module.exports = { order, complete, makeComplete };
