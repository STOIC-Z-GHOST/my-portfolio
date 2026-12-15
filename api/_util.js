/* Small helpers shared by api/quote.js and api/telegram.js. The leading underscore keeps this file from becoming a public address. */
const crypto = require('crypto');

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/* trims, drops control characters and cuts to a length, so nothing odd or huge gets forwarded */
const clean = (s, max) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);

/* A simple in-memory limiter. It resets when the function restarts and is not shared between copies of it,
   so it is a deterrent against casual abuse, not a guarantee. */
const hits = new Map();
function limited(key, max, ms) {
  const now = Date.now();
  const recent = (hits.get(key) || []).filter(t => now - t < ms);
  if (recent.length >= max) { hits.set(key, recent); return true; }
  recent.push(now); hits.set(key, recent);
  if (hits.size > 5000) hits.clear();
  return false;
}

/* Telegram Bot API call. Returns the parsed reply, or { ok:false } on any failure. */
async function tg(method, body) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return { ok: false, error: 'not set' };
  if ((method === 'sendMessage' || method === 'editMessageText') && body && body.link_preview_options === undefined && body.disable_web_page_preview === undefined) body = Object.assign({ link_preview_options: { is_disabled: true } }, body);   /* never show link preview cards in the bot's messages */
  try {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 6000);
    const r = await fetch('https://api.telegram.org/bot' + token + '/' + method, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal });
    clearTimeout(timer);
    return (await r.json().catch(() => null)) || { ok: false, error: 'bad reply' };
  } catch (e) { return { ok: false, error: 'network' }; }
}

/* Checks the data Telegram hands to a Mini App, as Telegram documents it: an HMAC over the sorted fields, keyed from the bot token.
   Returns { user } when it is genuine and fresh, otherwise null. */
function checkInitData(initData, maxAgeSec) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token || !initData || typeof initData !== 'string' || initData.length > 4000) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;
  params.delete('hash');
  const data = [...params.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map(([k, v]) => k + '=' + v).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  const calc = crypto.createHmac('sha256', secret).update(data).digest('hex');
  const a = Buffer.from(calc), b = Buffer.from(hash);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  const age = Date.now() / 1000 - Number(params.get('auth_date') || 0);
  if (!(age > -60 && age <= (maxAgeSec || 86400))) return null;
  let user = null; try { user = JSON.parse(params.get('user') || 'null'); } catch (e) {}
  return { user };
}

/* Sends one email through Brevo's transactional API. Needs BREVO_API_KEY and MAIL_FROM (an address on a domain you verified in Brevo). */
async function brevo(msg) {
  const key = process.env.BREVO_API_KEY, from = process.env.MAIL_FROM;
  if (!key || !from) return { ok: false, error: 'not set' };
  try {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST', signal: ctl.signal,
      headers: { 'api-key': key, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: { name: process.env.MAIL_FROM_NAME || 'Nigat', email: from }, to: msg.to, replyTo: msg.replyTo || { email: from }, subject: msg.subject, htmlContent: msg.html, textContent: msg.text })
    });
    clearTimeout(timer);
    return { ok: r.ok, status: r.status };
  } catch (e) { return { ok: false, error: 'network' }; }
}

const SITE = () => (process.env.SITE_URL || 'https://nigat.us.ci').replace(/\/$/, '');

module.exports = { esc, clean, limited, tg, checkInitData, brevo, SITE };
