/* Reads the Commercial Bank of Ethiopia USD selling rate and returns it as JSON:
   { rate, source, checkedAt, bankUpdated }  or  { rate: null } when it cannot be read.
   The site then shows its fallback rate and says it is approximate.
   Vercel serverless function at /api/rate. Open it in your browser after you deploy to check what it returns. */
const SOURCES = [
  'https://combanketh.et/cbeapi/daily-exchange-rates/',
  'https://combanketh.et/exchange-rates'
];
let cache = null;

function num(v){ const n = typeof v === 'string' ? parseFloat(v.replace(/,/g,'')) : v; return typeof n === 'number' && isFinite(n) ? n : null; }
function isUsd(o){ return Object.values(o).some(v => typeof v === 'string' && /^(USD|US ?DOLLAR)$/i.test(v.trim())) || (o.currency && typeof o.currency === 'object' && isUsd(o.currency)); }

/* find the USD row anywhere in the JSON and pick its selling rate (transaction first, then any non-cash, then cash) */
function pick(node){
  if (Array.isArray(node)) { for (const x of node) { const r = pick(x); if (r) return r; } return null; }
  if (!node || typeof node !== 'object') return null;
  if (isUsd(node)) {
    const sells = Object.entries(node).filter(([k,v]) => /sell/i.test(k) && num(v) !== null);
    const order = [/trans/i, /^(?!.*cash)/i, /cash/i];
    for (const re of order) {
      const hit = sells.find(([k]) => re.test(k));
      if (hit) {
        const date = Object.entries(node).find(([k,v]) => /date|updated/i.test(k) && typeof v === 'string');
        return { rate: num(hit[1]), bankUpdated: date ? date[1] : null };
      }
    }
  }
  for (const v of Object.values(node)) { const r = pick(v); if (r) return r; }
  return null;
}

async function read(url){
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000);
  try {
    const res = await fetch(url, { signal: ctl.signal, headers: { 'accept': 'application/json,text/html', 'user-agent': 'Mozilla/5.0 (rate-check)' } });
    if (!res.ok) return null;
    const text = await res.text();
    try { return pick(JSON.parse(text)); } catch (e) { return null; }   /* HTML pages that load rates with JavaScript have no data to read */
  } finally { clearTimeout(t); }
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  if (cache && Date.now() - cache.t < 600000) { res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=300'); return res.status(200).send(JSON.stringify(cache.v)); }
  for (const url of SOURCES) {
    try {
      const r = await read(url);
      if (r && r.rate > 50 && r.rate < 500) {
        const v = { rate: r.rate, source: 'Commercial Bank of Ethiopia', checkedAt: new Date().toISOString(), bankUpdated: r.bankUpdated };
        cache = { t: Date.now(), v };
        res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=300');
        return res.status(200).send(JSON.stringify(v));
      }
    } catch (e) { /* try the next source */ }
  }
  res.setHeader('Cache-Control', 's-maxage=120');
  return res.status(200).send(JSON.stringify({ rate: null }));
};
