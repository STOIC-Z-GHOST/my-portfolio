/* The bot's webhook: Telegram posts every message sent to the bot here. It lets the bot
     - greet people and open the quote builder as a Mini App (/start),
     - pass what customers write to you, tagged #u<their id>,
     - send your reply back when you answer one of those messages (reply to the message that carries the tag).
   Nothing is stored: the customer's id travels inside the message text you receive. */
const { esc, clean, limited, tg, SITE } = require('./_util');

const GREETING = 'Hi! I am the Nigat bot. Tap the button to build a price estimate, or just write your question here and Nahom will reply.';
const THANKS = 'Thanks for contacting us! We will be in touch soon with your price and all the details.';
const send = (res, code, obj) => res.status(code).send(JSON.stringify(obj || { ok: true }));

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'POST') return send(res, 405, { ok: false });
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || req.headers['x-telegram-bot-api-secret-token'] !== secret) return send(res, 401, { ok: false });
  let u = req.body; if (typeof u === 'string') { try { u = JSON.parse(u); } catch (e) { u = null; } }
  const m = u && u.message;
  if (!m || !m.from || !m.chat || m.chat.type !== 'private') return send(res);
  const admin = String(process.env.TELEGRAM_ADMIN_CHAT_ID || ''), from = String(m.from.id), text = clean(m.text || m.caption || '', 3000);

  /* you, replying to a customer */
  if (from === admin) {
    const quoted = m.reply_to_message ? String(m.reply_to_message.text || m.reply_to_message.caption || '') : '';
    const id = (quoted.match(/#u(\d{5,15})/) || [])[1];
    if (id && (m.text || m.caption)) {
      const r = await tg('sendMessage', { chat_id: id, text });
      await tg('sendMessage', { chat_id: admin, text: r.ok ? 'Sent.' : 'Could not send. The person may have blocked the bot, or never started it.', reply_to_message_id: m.message_id });
    } else if (id) {
      await tg('copyMessage', { chat_id: id, from_chat_id: admin, message_id: m.message_id });
    } else if (/^\/(start|help)/.test(text)) {
      await tg('sendMessage', { chat_id: admin, text: 'Quote requests and customer messages arrive here. To answer one, reply to that message (the one with the #u number) and I will pass your answer on.' });
    }
    return send(res);
  }

  /* a customer */
  if (/^\/start/.test(text)) {
    await tg('sendMessage', { chat_id: from, text: GREETING, reply_markup: { inline_keyboard: [[{ text: 'Get a price', web_app: { url: SITE() + '/pricing.html?tg=1' } }]] } });
    return send(res);
  }
  const who = [m.from.first_name, m.from.last_name].filter(Boolean).join(' ') + (m.from.username ? ' @' + m.from.username : '');
  await tg('sendMessage', { chat_id: admin, parse_mode: 'HTML', text: '<b>Message</b>  #u' + from + '\n' + esc(who) + (text ? '\n\n' + esc(text) : '') });
  if (!text) await tg('copyMessage', { chat_id: admin, from_chat_id: from, message_id: m.message_id });
  if (!limited('ack:' + from, 1, 60 * 60e3)) await tg('sendMessage', { chat_id: from, text: THANKS });
  return send(res);
};
