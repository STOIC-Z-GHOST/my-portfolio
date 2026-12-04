/* Finds today's USD to ETB rate and returns JSON:
   { rate, kind, source, checkedAt, ... }  or  { rate: null } when nothing can be read.
   The site then shows dollars only (there is no fixed number). The order of sources is explained below.
   Vercel serverless function at /api/rate.

   TO SEE WHAT CBE REALLY SENDS: after you deploy, open  /api/rate?debug=1
   It lists every address tried, the HTTP status, the content type and the first part of the reply. */
const ADDIS = 'Africa/Addis_Ababa';
const CBE = 'https://combanketh.et/cbeapi/daily-exchange-rates';
const PAGE = 'https://combanketh.et/exchange-rates';
let cache = null;

/* Order of preference for the birr rate:
     1. the Commercial Bank of Ethiopia rate, when it can be read
     2. the newest daily market rate, when it is dated today or yesterday
     3. SECOND FALLBACK: an estimate for today from the last 7 daily market rates. It drops odd readings and
        fits a straight line through the rest (a plain average when there are under 4 days). It is kept within
        1.5% of the average so one bad day can never swing the price.
   If none of these can be read, no rate is returned and the site shows dollars only. There is no fixed number. */
const WINDOW = 7;
function estimate(pts, todayStr){
  const by = {}; pts.forEach(p => { if (p && /^\d{4}-\d{2}-\d{2}$/.test(p.d) && p.e > 50 && p.e < 500) by[p.d] = p.e; });   /* one value per date */
  const newestDate = Object.keys(by).sort().pop();
  let a = Object.keys(by).sort().map(d => ({ d, t: Date.parse(d + 'T00:00:00Z') / 864e5, e: by[d] }));
  if (!a.length) return null;
  const med = a.map(x => x.e).sort((x, y) => x - y)[a.length >> 1];
  a = a.filter(x => Math.abs(x.e - med) / med < 0.04);                                          /* drop one-off bad readings */
  const n = a.length, last = a[n - 1], avg = a.reduce((t, x) => t + x.e, 0) / n;
  let rate = last.e, method = 'latest';
  if (n >= 2) { rate = avg; method = 'average'; }
  if (n >= 4) {
    const mt = a.reduce((t, x) => t + x.t, 0) / n;
    let sxx = 0, sxy = 0; a.forEach(x => { sxx += (x.t - mt) * (x.t - mt); sxy += (x.t - mt) * (x.e - avg); });
    const slope = sxx ? sxy / sxx : 0, today = Date.parse(todayStr + 'T00:00:00Z') / 864e5;
    rate = Math.min(avg * 1.015, Math.max(avg * 0.985, avg + slope * (today - mt))); method = 'trend';
  }
  return { rate: Math.round(rate * 100) / 100, days: n, method, average: Math.round(avg * 100) / 100, latest: last.e, latestDate: last.d, newest: by[newestDate], newestDate };
}

/* yyyy-mm-dd in Addis Ababa time, today minus n days */
function ymd(n){ return new Intl.DateTimeFormat('en-CA', { timeZone: ADDIS }).format(new Date(Date.now() - n * 864e5)); }

/* ---------- where the rate comes from ----------
   Group A is asked every time: the bank, the free daily market data, and three free sources with no key.
   Group B (Open Exchange Rates, Fixer) has monthly request limits on free keys, so it is asked ONLY when
   group A gave nothing fresh. Add a key as a Vercel environment variable to switch each one on:
     OPENEXCHANGE_APP_ID   Open Exchange Rates, hourly updates, free plan 1,000 requests a month
     FIXER_KEY             Fixer, hourly updates, free plan 100 requests a month
     ALLRATES_KEY          AllRatesToday, the bank boards read hourly
   Order of preference when the bank cannot be read:
     currency-api (dated today or yesterday) > Open Exchange Rates > Fixer > ExchangeRate-API > Frankfurter > exchange.et
   Change ORDER below to re-rank them. */
const ORDER = ['capi', 'oxr', 'fixer', 'erapi', 'frankfurter', 'exchange.et'];
const OXR_KEY = process.env.OPENEXCHANGE_APP_ID, FIXER_KEY = process.env.FIXER_KEY;

function addisDate(ms){ return new Intl.DateTimeFormat('en-CA', { timeZone: ADDIS }).format(new Date(ms)); }

/* exchange.et: its page format could not be checked, so this reads JSON if it is JSON, otherwise looks for the USD row in the page text */
function scrapeExchangeEt(text){
  try { const r = pick(JSON.parse(text)); if (r && r.rate) return { rate: r.rate, date: /^\d{4}-\d{2}-\d{2}/.test(r.bankUpdated || '') ? r.bankUpdated.slice(0, 10) : null }; } catch (e) {}
  const t = String(text).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
  const m = t.match(/\b(?:USD|US ?Dollar)\b[^0-9]{0,40}(\d{2,3}(?:\.\d{1,6})?)(?:[^0-9]{1,40}(\d{2,3}(?:\.\d{1,6})?))?/i);
  if (!m) return null;
  const buy = num(m[1]), sell = m[2] ? num(m[2]) : null;
  const rate = sell && Math.abs(sell - buy) / buy < 0.05 ? sell : buy;     /* a buy and a sell side by side: take the selling rate */
  return rate > 100 && rate < 300 ? { rate, date: null } : null;
}

function groupA(){
  const list = [];
  /* the bank's own public API, as its documentation gives it (the _limit=1 part must stay). Today first, then back a couple of days for weekends and holidays.
     From some hosting regions this address does not answer, so each try gives up after 3 seconds */
  for (const n of [0, 1, 2]) list.push({ url: CBE + '/?_limit=1&Date=' + ymd(n), bank: true, timeout: 3000 });
  if (process.env.ALLRATES_KEY) list.push({ url: 'https://allratestoday.com/api/v1/bank-rates/et/cbeth?ccy=USD', key: process.env.ALLRATES_KEY, via: 'allratestoday' });
  /* free daily market data, no key. The "latest" copies can be a day or more old on a CDN, so also ask for each of the last 7 dated copies (see estimate above) */
  list.push({ url: 'https://latest.currency-api.pages.dev/v1/currencies/usd.json', via: 'currency-api', market: true, src: 'capi' });
  list.push({ url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json', via: 'currency-api', market: true, src: 'capi' });
  for (let n = 0; n < WINDOW; n++) {
    const d = ymd(n), p = d.split('-').map(Number);
    list.push({ url: 'https://' + d + '.currency-api.pages.dev/v1/currencies/usd.json', via: 'currency-api', market: true, src: 'capi' });
    list.push({ url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@' + p[0] + '.' + p[1] + '.' + p[2] + '/v1/currencies/usd.json', via: 'currency-api', market: true, src: 'capi' });
  }
  /* free sources with no key and no request limit worth worrying about */
  list.push({ url: 'https://open.er-api.com/v6/latest/USD', src: 'erapi', via: 'er-api', parse: j => j && j.rates && num(j.rates.ETB) ? { rate: num(j.rates.ETB), date: j.time_last_update_unix ? addisDate(j.time_last_update_unix * 1000) : null } : null });
  list.push({ url: 'https://api.frankfurter.dev/v2/rate/USD/ETB', src: 'frankfurter', via: 'frankfurter', parse: j => j && num(j.rate) ? { rate: num(j.rate), date: j.date || null } : null });
  list.push({ url: 'https://exchange.et/', src: 'exchange.et', via: 'exchange.et', text: true, timeout: 3000, parse: scrapeExchangeEt });
  return list;
}
function groupB(){
  const list = [];
  if (OXR_KEY) list.push({ url: 'https://openexchangerates.org/api/latest.json?app_id=' + encodeURIComponent(OXR_KEY), src: 'oxr', via: 'openexchangerates', timeout: 3500,
    parse: j => j && j.rates && num(j.rates.ETB) ? { rate: num(j.rates.ETB), date: j.timestamp ? addisDate(j.timestamp * 1000) : null } : null });
  if (FIXER_KEY) {
    const fx = j => j && j.success !== false && j.rates && num(j.rates.ETB) && num(j.rates.USD) ? { rate: num(j.rates.ETB) / num(j.rates.USD), date: j.date || (j.timestamp ? addisDate(j.timestamp * 1000) : null) } : null;   /* free Fixer plans use EUR as the base, so USD to ETB goes through EUR */
    const q = 'data.fixer.io/api/latest?access_key=' + encodeURIComponent(FIXER_KEY) + '&symbols=USD,ETB';
    list.push({ url: 'https://' + q, alt: 'http://' + q, src: 'fixer', via: 'fixer', timeout: 3500, parse: fx });   /* some free plans only answer on http, so http is tried only if https fails */
  }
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
  const t0 = Date.now(), ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), s.timeout || 6000);
  const out = { url: s.url.replace(/(app_id|access_key)=[^&]+/, '$1=***'), via: s.via, src: s.src, status: null, type: null, ms: 0, sample: '', hit: null };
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
    if (s.parse && s.text) { const r = s.parse(text); if (r && r.rate > 50 && r.rate < 500) out.hit = { rate: r.rate, bankUpdated: r.date || ymd(0), market: true, undated: !r.date }; return out; }
    let j; try { j = JSON.parse(text); } catch (e) { out.sample = '[not JSON] ' + out.sample; return out; }   /* pages that load rates with JavaScript have no data to read */
    if (s.parse) { const r = s.parse(j); if (r && r.rate > 50 && r.rate < 500) out.hit = { rate: r.rate, bankUpdated: r.date || ymd(0), market: true, undated: !r.date }; }
    else if (s.via === 'allratestoday' && j && typeof j === 'object' && num(j.sell) !== null) out.hit = { rate: num(j.sell), bankUpdated: j.bank_updated_at || null };
    else if (s.market) { const m = j && j.usd && num(j.usd.etb); if (m) out.hit = { rate: m, bankUpdated: j.date || null, market: true }; }
    else out.hit = pick(j);
  } catch (e) { out.sample = 'error: ' + (e && e.name === 'AbortError' ? 'timed out' : e && e.message); }
  finally { clearTimeout(timer); out.ms = Date.now() - t0; }
  return out;
}

/* Runs group A but does not wait for slow stragglers: it stops as soon as a bank rate arrives, or shortly after the free daily data is in */
function runA(list, graceMs, ok){
  return new Promise(resolve => {
    const results = []; let pending = list.length, capiLeft = list.filter(x => x.src === 'capi').length, timer = null; const t0 = Date.now();
    const finish = () => { clearTimeout(timer); resolve(results.slice()); };
    list.forEach(sx => attempt(sx).then(r => {
      results.push(r); pending--; if (sx.src === 'capi') capiLeft--;
      if (ok(r) && !r.hit.market) return finish();                      /* a bank rate is the best answer, so stop waiting */
      if (pending === 0) return finish();
      if (capiLeft === 0 && !timer) timer = setTimeout(finish, Math.max(0, graceMs - (Date.now() - t0)));   /* daily data is in: give the bank a short moment */
    }));
  });
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  const debug = req.url && /[?&]debug=1/.test(req.url);
  if (!debug && cache && Date.now() - cache.t < 600000) { res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=300'); return res.status(200).send(JSON.stringify(cache.v)); }
  const ok = r => r.hit && r.hit.rate > 50 && r.hit.rate < 500;
  const recent = r => ok(r) && String(r.hit.bankUpdated).slice(0, 10) >= ymd(1);      /* dated today or yesterday */
  const resA = await runA(groupA(), 2200, ok);                           /* all at once, so the function stays well under 10 seconds */
  const all = resA.slice();
  const now = () => new Date().toISOString();
  const capiPts = resA.filter(r => r.src === 'capi' && ok(r)).map(r => ({ d: r.hit.bankUpdated, e: r.hit.rate }));
  const est = estimate(capiPts, ymd(0));
  const bank = resA.find(r => ok(r) && !r.hit.market);                   /* 1. a readable bank rate comes first, as posted */
  let v = null, how = '';
  if (bank) { v = { rate: bank.hit.rate, kind: 'bank', source: bank.via ? 'AllRatesToday (Commercial Bank of Ethiopia board)' : 'Commercial Bank of Ethiopia', via: bank.via === 'allratestoday' ? 'allratestoday' : null, checkedAt: now(), bankUpdated: bank.hit.bankUpdated }; how = 'bank'; }
  else if (est && est.newestDate >= ymd(1)) { v = { rate: est.newest, kind: 'market', source: 'Market rate (currency-api), newest copy', via: null, days: 1, method: 'newest', asOf: est.newestDate, checkedAt: now(), bankUpdated: est.newestDate }; how = 'currency-api newest'; }
  else {
    const resB = await Promise.all(groupB().map(async s => { const a = await attempt(s); return !ok(a) && s.alt ? attempt({ ...s, url: s.alt }) : a; }));   /* keys with monthly limits are used only when nothing fresh came back above */
    all.push(...resB);
    const pool = resA.concat(resB).filter(r => r.src && r.src !== 'capi' && recent(r)).sort((x, y) => ORDER.indexOf(x.src) - ORDER.indexOf(y.src));
    const g = pool[0];
    if (g) { v = { rate: Math.round(g.hit.rate * 100) / 100, kind: 'market', source: 'Market rate (' + g.via + ')', via: g.via, days: 1, method: 'newest', asOf: String(g.hit.bankUpdated).slice(0, 10), checkedAt: now(), bankUpdated: g.hit.bankUpdated }; how = g.src; }
    else if (est) { v = { rate: est.rate, kind: 'market', source: 'Market rate (currency-api), ' + est.method + ' of ' + est.days + ' days', via: null, days: est.days, method: est.method, asOf: est.days > 1 ? ymd(0) : est.latestDate, average: est.average, latest: est.latest, checkedAt: now(), bankUpdated: est.latestDate }; how = '7-day estimate'; }
  }
  if (!v) v = { rate: null };
  if (debug) { res.setHeader('Cache-Control', 'no-store'); return res.status(200).send(JSON.stringify({ result: v, chosen: how || 'none', addisDate: ymd(0), keys: { openexchange: !!OXR_KEY, fixer: !!FIXER_KEY, allratestoday: !!process.env.ALLRATES_KEY }, attempts: all.map(r => ({ src: r.src || (r.hit && !r.hit.market ? 'bank' : null), url: r.url, status: r.status, type: r.type, ms: r.ms, found: r.hit ? r.hit.rate : null, date: r.hit ? r.hit.bankUpdated : null, sample: r.sample })) }, null, 2)); }
  if (v.rate) { cache = { t: Date.now(), v }; res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=300'); }
  else res.setHeader('Cache-Control', 's-maxage=120');
  return res.status(200).send(JSON.stringify(v));
};
module.exports.estimate = estimate;   /* exported only so the maths can be tested */
