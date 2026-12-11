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

/* Order of preference for the birr rate (the full list is in ORDER further down): exchange.et, the Commercial Bank of Ethiopia board,
   the free global feeds, Open Exchange Rates and Fixer, then Frankfurter.
   SECOND FALLBACK: an estimate for today from the last 7 daily market rates. It drops odd readings and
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
   For birr, exchange.et is asked first. It lists what 30 Ethiopian banks charge for US dollars, and the site uses
   its lowest SELLING rate (the "You need USD" figure), because a birr price has to buy the dollar price back.
   Order of preference (ORDER below, change it to re-rank):
     1. exchange.et             lowest bank selling rate, read from its public page
     2. bank                    the Commercial Bank of Ethiopia board (its own API, or AllRatesToday if ALLRATES_KEY is set)
     3. capi                    global currency feed, newest copy dated today or yesterday (latest.currency-api.pages.dev)
     4. erapi                   global currency feed (open.er-api.com)
     5. oxr, fixer              hourly feeds that need a key; their free plans have monthly limits, so they are asked
                                only when nothing above gave a fresh rate (OPENEXCHANGE_APP_ID, FIXER_KEY)
     6. frankfurter             central bank data
   Then the estimate from the last 7 daily copies, and if nothing works at all, no rate (the site shows dollars).
   Rate sources 3 to 6 are global mid-market rates, usually about 1% below a bank's selling rate. */
const ORDER = ['exchange.et', 'bank', 'capi', 'erapi', 'oxr', 'fixer', 'frankfurter'];
const OXR_KEY = process.env.OPENEXCHANGE_APP_ID, FIXER_KEY = process.env.FIXER_KEY;

function addisDate(ms){ return new Intl.DateTimeFormat('en-CA', { timeZone: ADDIS }).format(new Date(ms)); }

/* exchange.et's home page lists "You have USD" (the best price a bank pays you) and "You need USD" (the lowest price a bank sells
   you), each with a bank name and a date, next to the NBE reference rate and a parallel-market USDT figure. Only "You need USD" is
   used, and it has to sit just above the NBE reference rate, so the parallel-market number can never be picked by mistake. */
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function scrapeExchangeEt(text){
  const t = String(text).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
  const m = t.match(/You need USD\s*(\d{2,3}\.\d{1,6})\s*([A-Za-z][A-Za-z .&'-]{1,40}?)\s+((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{1,2}, \d{4})/i);
  if (!m) return null;
  const rate = num(m[1]), nbe = num((t.match(/NBE reference rate\s*(\d{2,3}\.\d+)/i) || [])[1]);
  if (nbe ? (rate < nbe || rate > nbe * 1.06) : (rate < 100 || rate > 300)) return null;
  const d = m[3].match(/([A-Za-z]+) (\d{1,2}), (\d{4})/);
  const date = d && MONTHS[d[1].slice(0, 3).toLowerCase()] ? d[3] + '-' + String(MONTHS[d[1].slice(0, 3).toLowerCase()]).padStart(2, '0') + '-' + d[2].padStart(2, '0') : null;
  return { rate, date, label: 'lowest bank selling rate on exchange.et (' + m[2].trim() + ')' };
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
    if (s.parse && s.text) { const r = s.parse(text); if (r && r.rate > 50 && r.rate < 500) out.hit = { rate: r.rate, bankUpdated: r.date || ymd(0), market: true, undated: !r.date, label: r.label }; return out; }
    let j; try { j = JSON.parse(text); } catch (e) { out.sample = '[not JSON] ' + out.sample; return out; }   /* pages that load rates with JavaScript have no data to read */
    if (s.parse) { const r = s.parse(j); if (r && r.rate > 50 && r.rate < 500) out.hit = { rate: r.rate, bankUpdated: r.date || ymd(0), market: true, undated: !r.date }; }
    else if (s.via === 'allratestoday' && j && typeof j === 'object' && num(j.sell) !== null) out.hit = { rate: num(j.sell), bankUpdated: j.bank_updated_at || null };
    else if (s.market) { const m = j && j.usd && num(j.usd.etb); if (m) out.hit = { rate: m, bankUpdated: j.date || null, market: true }; }
    else out.hit = pick(j);
  } catch (e) { out.sample = 'error: ' + (e && e.name === 'AbortError' ? 'timed out' : e && e.message); }
  finally { clearTimeout(timer); out.ms = Date.now() - t0; }
  return out;
}

/* Runs group A but does not wait for slow stragglers. It stops as soon as exchange.et answers, or once exchange.et has failed and
   the free daily data is in, or shortly after the free daily data is in (a short moment for exchange.et and the bank). */
function runA(list, graceMs, ok){
  return new Promise(resolve => {
    const results = []; let pending = list.length, capiLeft = list.filter(x => x.src === 'capi').length, etLeft = list.filter(x => x.src === 'exchange.et').length, etHit = false, timer = null; const t0 = Date.now();
    const finish = () => { clearTimeout(timer); resolve(results.slice()); };
    list.forEach(sx => attempt(sx).then(r => {
      results.push(r); pending--;
      if (sx.src === 'capi') capiLeft--;
      if (sx.src === 'exchange.et') { etLeft--; if (ok(r)) etHit = true; }
      if (etHit || pending === 0) return finish();
      if (etLeft === 0 && capiLeft === 0 && results.some(ok)) return finish();
      if (capiLeft === 0 && !timer) timer = setTimeout(finish, Math.max(0, graceMs - (Date.now() - t0)));
    }));
  });
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  const debug = req.url && /[?&]debug=1/.test(req.url);
  if (!debug && cache && Date.now() - cache.t < 600000) { res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=300'); return res.status(200).send(JSON.stringify(cache.v)); }
  const ok = r => r.hit && r.hit.rate > 50 && r.hit.rate < 500;
  const recent = r => ok(r) && String(r.hit.bankUpdated).slice(0, 10) >= ymd(1);      /* dated today or yesterday */
  const resA = await runA(groupA(), 2200, ok);
  const all = resA.slice();
  const now = () => new Date().toISOString();
  const r2 = n => Math.round(n * 100) / 100;
  const capiPts = resA.filter(r => r.src === 'capi' && ok(r)).map(r => ({ d: r.hit.bankUpdated, e: r.hit.rate }));
  const est = estimate(capiPts, ymd(0));
  const capiFresh = !!(est && est.newestDate >= ymd(1));
  const choose = list => {                                              /* the first source in ORDER that has a fresh rate */
    for (const key of ORDER) {
      if (key === 'bank') { const g = list.find(r => ok(r) && !r.hit.market); if (g) return { key, g }; }
      else if (key === 'capi') { if (capiFresh) return { key }; }
      else { const g = list.find(r => r.src === key && recent(r)); if (g) return { key, g }; }
    }
    return null;
  };
  let choice = choose(resA);
  if (!choice) {
    const resB = await Promise.all(groupB().map(async s => { const a = await attempt(s); return !ok(a) && s.alt ? attempt({ ...s, url: s.alt }) : a; }));   /* keys with monthly limits are used only when nothing fresh came back above */
    all.push(...resB);
    choice = choose(resA.concat(resB));
  }
  let v = null, how = '';
  if (choice) {
    const { key, g } = choice; how = key;
    if (key === 'exchange.et') v = { rate: r2(g.hit.rate), kind: 'bank', source: g.hit.label, label: g.hit.label, via: 'exchange.et', checkedAt: now(), bankUpdated: g.hit.bankUpdated };
    else if (key === 'bank') v = { rate: g.hit.rate, kind: 'bank', source: g.via ? 'AllRatesToday (Commercial Bank of Ethiopia board)' : 'Commercial Bank of Ethiopia', via: g.via === 'allratestoday' ? 'allratestoday' : null, checkedAt: now(), bankUpdated: g.hit.bankUpdated };
    else if (key === 'capi') v = { rate: est.newest, kind: 'market', source: 'Market rate (currency-api), newest copy', via: null, days: 1, method: 'newest', asOf: est.newestDate, checkedAt: now(), bankUpdated: est.newestDate };
    else v = { rate: r2(g.hit.rate), kind: 'market', source: 'Market rate (' + g.via + ')', via: g.via, days: 1, method: 'newest', asOf: String(g.hit.bankUpdated).slice(0, 10), checkedAt: now(), bankUpdated: g.hit.bankUpdated };
  } else if (est) {
    how = '7-day estimate';
    v = { rate: est.rate, kind: 'market', source: 'Market rate (currency-api), ' + est.method + ' of ' + est.days + ' days', via: null, days: est.days, method: est.method, asOf: est.days > 1 ? ymd(0) : est.latestDate, average: est.average, latest: est.latest, checkedAt: now(), bankUpdated: est.latestDate };
  }
  if (!v) v = { rate: null };
  if (debug) { res.setHeader('Cache-Control', 'no-store'); return res.status(200).send(JSON.stringify({ result: v, chosen: how || 'none', order: ORDER, addisDate: ymd(0), keys: { openexchange: !!OXR_KEY, fixer: !!FIXER_KEY, allratestoday: !!process.env.ALLRATES_KEY }, attempts: all.map(r => ({ src: r.src || (r.hit && !r.hit.market ? 'bank' : null), url: r.url, status: r.status, type: r.type, ms: r.ms, found: r.hit ? r.hit.rate : null, date: r.hit ? r.hit.bankUpdated : null, label: r.hit && r.hit.label, sample: r.sample })) }, null, 2)); }
  if (v.rate) { cache = { t: Date.now(), v }; res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=300'); }
  else res.setHeader('Cache-Control', 's-maxage=120');
  return res.status(200).send(JSON.stringify(v));
};
module.exports.estimate = estimate;   /* exported only so the maths can be tested */
module.exports.scrapeExchangeEt = scrapeExchangeEt;
