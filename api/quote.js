/* Receives an estimate from the quote builder and delivers it, so nobody has to copy and paste.
     1. Telegram: your bot messages you (TELEGRAM_BOT_TOKEN and TELEGRAM_ADMIN_CHAT_ID).
     2. Email to you, as a backup copy (ADMIN_EMAIL, optional).
     3. An automatic reply to the visitor's email (BREVO_API_KEY and MAIL_FROM).
     4. When the page was opened inside Telegram as a Mini App, the bot also thanks the visitor in Telegram.
   If nothing can deliver to you, it answers 503 and the page falls back to the copy-and-paste options. */
const { esc, clean, limited, tg, checkInitData, brevo, SITE } = require('./_util');

const REPLY_TEXT = 'Thanks for contacting us! We will be in touch soon with your price and all the details.';
const SPAM_TEXT = 'If this message landed in your spam folder, please mark it as "Not spam" so our next messages reach you.';

function sameSite(origin, host) {
  try { const o = new URL(origin); return o.host === host || o.hostname === 'localhost' || o.hostname === '127.0.0.1' || /(^|\.)nigat\.us\.ci$/.test(o.hostname) || /\.vercel\.app$/.test(o.hostname); } catch (e) { return false; }
}
const send = (res, code, obj) => res.status(code).send(JSON.stringify(obj));

function autoReplyEmail(first) {
  const hi = first ? 'Hi ' + esc(first) + ',' : 'Hi,';
  const html = '<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#12303a;max-width:34rem">' +
    '<p>' + hi + '</p><p>' + REPLY_TEXT + '</p>' +
    '<p style="font-size:14px;color:#4a6670">' + SPAM_TEXT + '</p>' +
    '<p>Nahom<br>Nigat · <a href="' + SITE() + '" style="color:#12303a">' + SITE().replace(/^https?:\/\//, '') + '</a></p></div>';
  const text = (first ? 'Hi ' + first + ',' : 'Hi,') + '\n\n' + REPLY_TEXT + '\n\n' + SPAM_TEXT + '\n\nNahom\nNigat · ' + SITE() + '\n';
  return { html, text };
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return send(res, 405, { ok: false, error: 'POST only.' }); }
  if (req.headers.origin && !sameSite(req.headers.origin, req.headers.host)) return send(res, 403, { ok: false, error: 'Not allowed.' });

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
  if (!b || typeof b !== 'object') return send(res, 400, { ok: false, error: 'Something went wrong with the form.' });

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (limited('ip:' + ip, 6, 10 * 60e3)) return send(res, 429, { ok: false, error: 'That is a lot of requests. Please try again in a few minutes.' });
  if (b.hp) return send(res, 200, { ok: true, telegram: false, email: 'skipped' });   /* a hidden field only bots fill in: pretend it worked */

  const name = clean(b.name, 80), email = clean(b.email, 120), notes = clean(b.notes, 300), text = clean(b.text, 3000);
  const telegram = clean(b.telegram, 40).replace(/^@/, ''), phone = clean(b.phone, 30);
  const emailOk = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(email);
  const tgOk = /^[A-Za-z0-9_]{5,32}$/.test(telegram);
  const phoneOk = /^[+\d][\d\s()-]{6,19}$/.test(phone);
  const inTg = checkInitData(b.initData, 86400);            /* set when the page ran inside Telegram as a Mini App */
  const tgUser = inTg && inTg.user && inTg.user.id ? inTg.user : null;

  if (!name) return send(res, 400, { ok: false, error: 'Please add your name.' });
  if ((email && !emailOk) || (telegram && !tgOk) || (phone && !phoneOk)) return send(res, 400, { ok: false, error: 'Please check your email, Telegram username or phone number.' });
  if (!emailOk && !tgOk && !phoneOk && !tgUser) return send(res, 400, { ok: false, error: 'Please add an email, a Telegram username or a phone number so Nahom can reply.' });

  const adminChat = process.env.TELEGRAM_ADMIN_CHAT_ID, adminEmail = process.env.ADMIN_EMAIL;
  const canTelegram = !!(process.env.TELEGRAM_BOT_TOKEN && adminChat), canEmail = !!(process.env.BREVO_API_KEY && process.env.MAIL_FROM && adminEmail);
  if (!canTelegram && !canEmail) return send(res, 503, { ok: false, error: 'not set up' });

  /* ---- the message to you ---- */
  const lines = ['<b>New quote request</b>' + (tgUser ? '  #u' + tgUser.id : ''), '', '<b>Name:</b> ' + esc(name)];
  if (emailOk) lines.push('<b>Email:</b> ' + esc(email));
  if (tgOk) lines.push('<b>Telegram:</b> @' + esc(telegram));
  if (tgUser) lines.push('<b>Telegram (Mini App):</b> ' + esc([tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ')) + (tgUser.username ? ' @' + esc(tgUser.username) : '') + ' (id ' + tgUser.id + ')');
  if (phoneOk) lines.push('<b>Phone:</b> ' + esc(phone));
  if (notes) lines.push('<b>Note:</b> ' + esc(notes));
  lines.push('', '<pre>' + esc(text) + '</pre>');
  const buttons = [];
  const uname = tgOk ? telegram : tgUser && tgUser.username;
  if (uname) buttons.push({ text: 'Open @' + uname, url: 'https://t.me/' + uname });
  let adminTelegram = false, adminMail = false;
  if (canTelegram) {
    const r = await tg('sendMessage', { chat_id: adminChat, text: lines.join('\n').slice(0, 4000), parse_mode: 'HTML', disable_web_page_preview: true, ...(buttons.length ? { reply_markup: { inline_keyboard: [buttons] } } : {}) });
    adminTelegram = !!r.ok;
  }
  if (canEmail) {
    const r = await brevo({ to: [{ email: adminEmail }], replyTo: emailOk ? { email, name } : undefined, subject: 'New quote request from ' + name,
      text: 'Name: ' + name + '\nEmail: ' + (emailOk ? email : '-') + '\nTelegram: ' + (tgOk ? '@' + telegram : tgUser ? (tgUser.username ? '@' + tgUser.username : 'id ' + tgUser.id) : '-') + '\nPhone: ' + (phoneOk ? phone : '-') + '\n\n' + text + (notes ? '\n\nNote: ' + notes : ''),
      html: '<pre style="font-family:inherit;white-space:pre-wrap">' + esc('Name: ' + name + '\nEmail: ' + (emailOk ? email : '-') + '\nPhone: ' + (phoneOk ? phone : '-') + '\n\n' + text) + '</pre>' });
    adminMail = !!r.ok;
  }
  if (!adminTelegram && !adminMail) return send(res, 502, { ok: false, error: 'Could not deliver it from here.' });

  /* ---- thank-you to the visitor ---- */
  let emailResult = 'skipped';
  if (emailOk && process.env.BREVO_API_KEY && process.env.MAIL_FROM) {
    if (limited('mail:' + email.toLowerCase(), 2, 60 * 60e3)) emailResult = 'limited';
    else {
      const first = name.split(/\s+/)[0].replace(/[^\p{L}\p{M}'-]/gu, '').slice(0, 30);
      const m = autoReplyEmail(first);
      const r = await brevo({ to: [{ email, name }], subject: 'Thanks for contacting Nigat', html: m.html, text: m.text });
      emailResult = r.ok ? 'sent' : 'failed';
    }
  }
  if (tgUser && tgUser.allows_write_to_pm !== false) await tg('sendMessage', { chat_id: tgUser.id, text: REPLY_TEXT });
  return send(res, 200, { ok: true, telegram: adminTelegram, email: emailResult });
};
module.exports.autoReplyEmail = autoReplyEmail;
