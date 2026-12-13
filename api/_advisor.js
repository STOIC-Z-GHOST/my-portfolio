/* The plan advisor's engine, shared by the website chat (api/advise.js) and the Telegram bot (api/telegram.js).
   Gemini decides the next question or the recommendation; everything it says is checked against the real catalog from api/_kb.js
   before it is used. Gemini never sets prices: price() works the total out from the price list. The leading underscore keeps this file private. */
const KB = require('./_kb.js');
const MODELS = () => [process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
const KEYS = ['goal', 'business', 'location', 'size', 'languages', 'payments', 'budget', 'timeline', 'notes'];
const MAX_QUESTIONS = 4;
const ipHits = new Map();
let day = { d: '', n: 0 };

const str = (v, n) => (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')
  ? String(v).replace(/[\u0000-\u001f<>`*#]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '';

/* only these keys survive, so personal details (age, height, ID numbers...) never travel back and forth */
function cleanKnown(k) {
  const o = {};
  if (k && typeof k === 'object' && !Array.isArray(k)) for (const key of KEYS) { const v = str(k[key], 80); if (v) o[key] = v; }
  return o;
}

function cleanMessages(messages) {
  if (!Array.isArray(messages)) return null;
  const out = [];
  for (const m of messages.slice(-12)) {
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

function parse(text) {
  const t = String(text || '').replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '').trim();
  try { return JSON.parse(t); } catch (e) { /* try the first {...} block */ }
  const m = t.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch (e) { /* give up */ } }
  return null;
}

/* turn Gemini's JSON into something the page can trust, or null */
function shape(j, known) {
  if (!j || typeof j !== 'object') return null;
  const nk = Object.assign({}, known, cleanKnown(j.known));
  if (j.offtopic === true) return { off: true, known: nk };
  const plans = KB.catalog.plans, rec = j.recommend;
  if (rec && typeof rec === 'object') {
    let p = plans[Math.floor(+rec.plan)], custom = false;
    if (p && !p.usd) { custom = true; p = plans.filter(x => x.k === p.k && x.usd).pop(); }   /* quote-only plan: nearest priced one of its kind */
    if (p && p.usd) {
      const inc = ((KB.catalog.inc[p.k] || {})[p.l] || '').split(' '), ids = [];
      (Array.isArray(rec.addons) ? rec.addons : []).forEach(id => {
        id = String(id);
        const a = KB.catalog.addons.find(x => x.id === id);
        if (!a || ids.includes(id) || a.f.indexOf(p.k) < 0 || a.not === p.k + p.l || inc.includes(id)) return;
        ids.push(id);
      });
      return { known: nk, plan: p.i, addons: ids.slice(0, 8), why: str(rec.why, 280), say: str(j.say, 200), custom };
    }
  }
  const options = (Array.isArray(j.options) ? j.options : []).map(o => str(o, 40)).filter(Boolean).slice(0, 4), say = str(j.say, 260);
  if (say && options.length >= 2) return { known: nk, say, options, asking: KEYS.includes(j.asking) ? j.asking : '' };
  return null;
}

async function gen(model, key, system, contents, ms) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
      method: 'POST', signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { temperature: 0.3, maxOutputTokens: 900, responseMimeType: 'application/json' } })
    });
    if (!r.ok) {
      const why = await r.text().then(t => t.slice(0, 300)).catch(() => '');
      console.error('advise: Gemini', model, 'HTTP', r.status, why);
      return { ok: false, status: r.status };
    }
    const j = await r.json().catch(() => null);
    const parts = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts;
    const text = parts ? parts.map(p => p.text || '').join('').trim() : '';
    if (!text) console.error('advise: Gemini', model, 'sent no text, finishReason:', j && j.candidates && j.candidates[0] && j.candidates[0].finishReason);
    return text ? { ok: true, text } : { ok: false, status: 200 };
  } catch (e) { console.error('advise: Gemini', model, 'request failed:', e && e.name); return { ok: false, status: 0 }; } finally { clearTimeout(timer); }
}


/* does a typed message sound like "I want a website / store / bot / app"? Questions (how much...) are left to the normal chat */
const BUILD = /web ?site|\bsite\b|\bstore\b|\bshop\b|\bapp\b|\bbot\b|landing|booking|platform|portal|e-?commerce|\bhotel\b|\bsystem\b|ድር ?ጣቢያ|ዌብሳይት|ሱቅ|ቦት|መተግበሪያ/i;
const WANT = /\b(i|we)\b.{0,24}\b(want|need|would like|wish|plan|looking)\b|\b(build|make|create|design|develop)\s+(me|us|a|an|my|our)\b|እፈልጋለሁ|እፈልጋለን|ላሰራ|ማሰራት/i;
const QWORD = /^\s*(how|what|why|when|where|who|do|does|can|could|is|are|will|should)\b/i;
const wantsBuild = t => !QWORD.test(t) && BUILD.test(t) && WANT.test(t);

/* one advisor turn. Returns {ok:true, ...} (a question, a recommendation, or off:true) or {ok:false, reason}. ms = time budget */
async function run({ key, messages, known, asked, ms, complete }) {   /* complete(system, contents, ms) is optional: a function that asks another provider */
  const contents = cleanMessages(messages);
  if (!contents) return { ok: false, reason: 'bad_request' };
  known = cleanKnown(known); asked = Math.max(0, Math.min(8, Math.floor(+asked) || 0));
  if (asked > MAX_QUESTIONS + 1) return { ok: false, reason: 'too_long' };
  const base = KB.advisor + '\nKNOWN SO FAR (true, from earlier answers): ' + JSON.stringify(known) + '\nQUESTIONS ASKED SO FAR: ' + asked +
    (asked >= MAX_QUESTIONS ? '\nYou have used all your questions. You must recommend now.' : '') + '\n';
  const deadline = Date.now() + (ms || 9000);   /* stay inside the function time limit */
  let extra = '', result = null;
  try {
    for (let attempt = 0; attempt < 3 && !result; attempt++) {
      const left = deadline - Date.now();
      if (left < 1500) return { ok: false, reason: 'unavailable' };
      let r;
      if (complete) r = await complete(base + extra, contents, Math.min(left, 6500));
      else {
        r = null;
        for (const model of MODELS()) {
          const l2 = deadline - Date.now();
          if (l2 < 1500) break;
          r = await gen(model, key, base + extra, contents, Math.min(l2, 6500));
          if (r.ok || ![0, 200, 404, 429, 500, 502, 503, 504].includes(r.status)) break;
        }
      }
      if (!r || !r.ok) return { ok: false, reason: 'unavailable' };
      const s = shape(parse(r.text), known);
      if (!s) { extra += '\nYour last reply was not valid. Reply with the JSON object only.'; continue; }
      if (s.say && s.options) {
        if (asked >= MAX_QUESTIONS) { extra += '\nYou must recommend now. Do not ask another question.'; continue; }
        if (s.asking && s.known[s.asking]) {   /* it asked for something it already knows */
          extra += '\nYour last question asked for "' + s.asking + '" but you already know it: "' + s.known[s.asking] + '". Ask about a different missing fact, or recommend now.';
          continue;
        }
      }
      result = s;
    }
  } catch (e) { console.error('advise: failed', e && e.message); return { ok: false, reason: 'unavailable' }; }
  if (!result) return { ok: false, reason: 'unavailable' };
  return Object.assign({ ok: true }, result.off ? { off: true, known: result.known } : result);
}

/* the total for a plan and add-ons, worked out the same way the quote builder does it (launch discount applies to plan + add-ons) */
function price(i, ids) {
  const p = KB.catalog.plans[i];
  if (!p || !p.usd) return null;
  const off = Math.round((1 - p.now / p.usd) * 100) / 100, inc = ((KB.catalog.inc[p.k] || {})[p.l] || '').split(' ');
  let sub = p.usd; const items = [], monthly = [];
  (ids || []).forEach(id => {
    const a = KB.catalog.addons.find(x => x.id === id);
    if (!a || a.f.indexOf(p.k) < 0 || a.not === p.k + p.l || inc.includes(id)) return;
    if (a.m) monthly.push({ n: a.n, cost: a.p }); else { sub += a.p; items.push({ n: a.n, cost: a.p }); }
  });
  return { plan: p, off, items, monthly, total: sub - sub * off };
}

module.exports = { KEYS, MAX_QUESTIONS, cleanKnown, cleanMessages, run, price, wantsBuild, str };
