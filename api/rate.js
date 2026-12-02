/* Reads the Commercial Bank of Ethiopia USD selling rate and returns JSON:
   { rate, source, checkedAt, bankUpdated }  or  { rate: null } when it cannot be read.
   The site then shows its fallback rate and says it is approximate.
   Vercel serverless function at /api/rate.

   TO SEE WHAT CBE REALLY SENDS: after you deploy, open  /api/rate?debug=1
   It lists every address tried, the HTTP status, the content type and the first part of the reply. */
const ADDIS = 'Africa/Addis_Ababa';
const CBE = 'https://combanketh.et/cbeapi/daily-exchange-rates';
const PAGE = 'https://combanketh.et/exchange-rates';
let cache = null;

/* yyyy-mm-dd in Addis Ababa time, today minus n days */
function ymd(n){ return new Intl.DateTimeFormat('en-CA', { timeZone: ADDIS }).format(new Date(Date.now() - n * 864e5)); }

function sources(){
  const list = [];
  for (const n of [0, 1, 2]) {              /* today first, then back a couple of days for weekends and holidays */
    const d = ymd(n);
    list.push({ url: CBE + '/?Date=' + d, bank: true });
    list.push({ url: CBE + '/?date=' + d, bank: true });
  }
  list.push({ url: CBE + '/', bank: true });
  list.push({ url: PAGE, bank: true });
  /* free market-rate data (no key, updated daily). Used only when the bank sources above give nothing */
  /* The "latest" copies can be a day or more old on a CDN, so also ask for the last three dated copies and keep the newest */
  list.push({ url: 'https://latest.currency-api.pages.dev/v1/currencies/usd.json', via: 'currency-api', market: true });
  list.push({ url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json', via: 'currency-api', market: true });
  for (const n of [0, 1, 2]) {
    const d = ymd(n), p = d.split('-').map(Number);
    list.push({ url: 'https://' + d + '.currency-api.pages.dev/v1/currencies/usd.json', via: 'currency-api', market: true });
    list.push({ url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@' + p[0] + '.' + p[1] + '.' + p[2] + '/v1/currencies/usd.json', via: 'currency-api', market: true });
  }
  if (process.env.ALLRATES_KEY) list.push({ url: 'https://allratestoday.com/api/v1/bank-rates/et/cbeth?ccy=USD', key: process.env.ALLRATES_KEY, via: 'allratestoday' });
  return list;
}

function num(v){ const n = typeof v === 'string' ? parseFloat(v.replace(/,/g, '')) : v; return typeof n === 'number' && isFinite(n) ? n : null; }
function isUsd(o){
  return Object.values(o).some(v => typeof v === 'string' && /^(USD\b|US ?DOLLAR)/i.test(v.trim())) ||
         (o.currency && typeof o.currency === 'object' && isUsd(o.currency));
}

/* find the USD row anywhere in the JSON and take its selling rate (transaction first, then any non-cash, then cash) */
function pick(node){
  if (Array.isArray(node)) { for (const x of node) { const r = pick(x); if (r) return r; } return null; }
  if (!node || typeof node !== 'object') return null;
  if (isUsd(node)) {
    const sells = Object.entries(node).filter(([k, v]) => /sell/i.test(k) && num(v) !== null);
    for (const re of [/trans/i, /^(?!.*cash)/i, /cash/i]) {
      const hit = sells.find(([k]) => re.test(k));
      if (hit) {
        const date = Object.entries(node).find(([k, v]) => /date|updated/i.test(k) && typeof v === 'string');
        return { rate: num(hit[1]), bankUpdated: date ? date[1] : null };
      }
    }
  }
  for (const v of Object.values(node)) { const r = pick(v); if (r) return r; }
  return null;
}

async function attempt(s){
  const t0 = Date.now(), ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 7000);
  const out = { url: s.url, via: s.via, status: null, type: null, ms: 0, sample: '', hit: null };
  try {
    const headers = {
      'accept': 'application/json, text/plain, */*',
      'accept-language': 'en-US,en;q=0.9',
      'referer': PAGE,
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'
    };
    if (s.key) headers.authorization = 'Bearer ' + s.key;
    const res = await fetch(s.url, { signal: ctl.signal, headers, redirect: 'follow' });
    out.status = res.status; out.type = res.headers.get('content-type');
    const text = await res.text();
    out.sample = text.slice(0, 280).replace(/\s+/g, ' ');
    if (!res.ok) return out;
    let j; try { j = JSON.parse(text); } catch (e) { out.sample = '[not JSON] ' + out.sample; return out; }   /* pages that load rates with JavaScript have no data to read */
    if (s.via === 'allratestoday' && j && typeof j === 'object' && num(j.sell) !== null) out.hit = { rate: num(j.sell), bankUpdated: j.bank_updated_at || null };
    else if (s.market) { const m = j && j.usd && num(j.usd.etb); if (m) out.hit = { rate: m, bankUpdated: j.date || null, market: true }; }
    else out.hit = pick(j);
  } catch (e) { out.sample = 'error: ' + (e && e.name === 'AbortError' ? 'timed out after 7s' : e && e.message); }
  finally { clearTimeout(timer); out.ms = Date.now() - t0; }
  return out;
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  const debug = req.url && /[?&]debug=1/.test(req.url);
  if (!debug && cache && Date.now() - cache.t < 600000) { res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=300'); return res.status(200).send(JSON.stringify(cache.v)); }
  const list = sources();
  const results = await Promise.all(list.map(attempt));            /* all at once, so the function stays under 10 seconds */
  const ok = r => r.hit && r.hit.rate > 50 && r.hit.rate < 500;
  const newest = results.filter(r => ok(r) && r.hit.market).sort((x, y) => String(y.hit.bankUpdated).localeCompare(String(x.hit.bankUpdated)))[0];
  const good = results.find(r => ok(r) && !r.hit.market) || newest;   /* bank rate first, then the newest market rate */
  const v = good ? { rate: good.hit.rate, kind: good.hit.market ? 'market' : 'bank', source: good.hit.market ? 'Market rate (currency-api)' : good.via ? 'AllRatesToday (Commercial Bank of Ethiopia board)' : 'Commercial Bank of Ethiopia', via: good.via === 'allratestoday' ? 'allratestoday' : null, checkedAt: new Date().toISOString(), bankUpdated: good.hit.bankUpdated } : { rate: null };
  if (debug) { res.setHeader('Cache-Control', 'no-store'); return res.status(200).send(JSON.stringify({ result: v, addisDate: ymd(0), attempts: results.map(r => ({ url: r.url, status: r.status, type: r.type, ms: r.ms, found: r.hit ? r.hit.rate : null, sample: r.sample })) }, null, 2)); }
  if (good) { cache = { t: Date.now(), v }; res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=300'); }
  else res.setHeader('Cache-Control', 's-maxage=120');
  return res.status(200).send(JSON.stringify(v));
};
