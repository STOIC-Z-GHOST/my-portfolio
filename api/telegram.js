/* The bot's webhook: Telegram posts every message sent to the bot here. It lets the bot
     - greet people and open the quote builder as a Mini App (/start),
     - pass what customers write to you, tagged #u<their id>,
     - send your reply back when you answer one of those messages (reply to the message that carries the tag),
   - run the smart plan advisor (the same one as on the website) when a customer taps Find my plan or writes what they want to build.
   Nothing is stored for good: the customer's id travels inside the message text you receive, and the advisor keeps what it has learned in memory
   for a while and also inside a hidden link in its own message, so a tap on one of its buttons still works after the function restarts. */
const { esc, clean, limited, tg, SITE } = require('./_util');
const adv = require('./_advisor');

const GREETING = 'Hi! I am the Nigat bot. Tap Get a price to build an estimate, tap Find my plan and I will ask a few quick questions, or just write here and Nahom will reply.';
const GREETING_PLAIN = 'Hi! I am the Nigat bot. Tap the button to build a price estimate, or just write your question here and Nahom will reply.';
const THANKS = 'Thanks for contacting us! We will be in touch soon with your price and all the details.';
const send = (res, code, obj) => res.status(code).send(JSON.stringify(obj || { ok: true }));

const STARTERS = ['I want a website for my business', 'I want an online store', 'I want a Telegram bot'];
const STARTER_LABELS = ['A website for my business', 'An online store', 'A Telegram bot'];
const sessions = new Map();   /* chat id -> { known, asked, msgs, first, t } */
const seen = [];              /* update ids already handled, because Telegram resends an update when we answer too slowly */
const usd = n => '$' + Math.round(n).toLocaleString('en-US');
const keyOn = () => !!process.env.GEMINI_API_KEY;
const who = u => [u.first_name, u.last_name].filter(Boolean).join(' ') + (u.username ? ' @' + u.username : '');

/* what the advisor has learned travels inside a hidden link at the end of its message, so it survives a restart */
function stateLink(st) {
  let m = st.msgs.slice(-4).map(x => [x.role === 'bot' ? 'b' : 'u', x.text.slice(0, 100)]), enc;
  for (;;) {
    enc = Buffer.from(JSON.stringify({ k: st.known, a: st.asked, f: (st.first || '').slice(0, 100), m })).toString('base64url');
    if (enc.length <= 1700 || !m.length) break;
    m = m.slice(1);
  }
  return '<a href="' + SITE() + '/?s=' + enc + '">&#8203;</a>';
}
function readState(msg) {
  try {
    const e = (msg.entities || []).find(x => x.type === 'text_link' && /[?&]s=/.test(x.url || ''));
    if (!e) return null;
    const j = JSON.parse(Buffer.from(e.url.split('s=')[1].split('&')[0], 'base64url').toString('utf8'));
    return { known: adv.cleanKnown(j.k), asked: Math.max(0, Math.min(8, +j.a || 0)), first: String(j.f || ''), msgs: (Array.isArray(j.m) ? j.m : []).map(x => ({ role: x[0] === 'b' ? 'bot' : 'user', text: String(x[1] || '') })) };
  } catch (e) { return null; }
}
function keep(chat, st) {
  st.t = Date.now(); sessions.set(chat, st);
  if (sessions.size > 500) { const old = [...sessions.entries()].sort((a, b) => a[1].t - b[1].t)[0]; sessions.delete(old[0]); }
}
function mine(chat) { const st = sessions.get(chat); return st && Date.now() - st.t < 45 * 60e3 ? st : null; }

async function getRate() {
  try {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 2000);
    const r = await fetch(SITE() + '/api/rate', { signal: ctl.signal }); clearTimeout(timer);
    const j = await r.json(); return j && +j.rate > 50 && +j.rate < 500 ? +j.rate : 0;
  } catch (e) { return 0; }
}
const etb = (u, rate) => { const e = u * rate, st = e >= 50000 ? 500 : 100; return (Math.round(e / st) * st).toLocaleString('en-US') + ' ETB'; };

/* hand a customer's message to you, as before */
async function pass(from, user, text, m) {
  const admin = String(process.env.TELEGRAM_ADMIN_CHAT_ID || '');
  await tg('sendMessage', { chat_id: admin, parse_mode: 'HTML', text: '<b>Message</b>  #u' + from + '\n' + esc(who(user)) + (text ? '\n\n' + esc(text) : '') });
  if (!text && m) await tg('copyMessage', { chat_id: admin, from_chat_id: from, message_id: m.message_id });
}

async function startAdvisor(chat) {
  keep(chat, { known: {}, asked: 0, msgs: [], first: '' });
  await tg('sendMessage', { chat_id: chat, text: 'Tell me what you would like to build, in your own words, or tap one. I will only ask what I still need.',
    reply_markup: { inline_keyboard: STARTER_LABELS.map((t, i) => [{ text: t, callback_data: 'adv:s:' + i }]).concat([[{ text: 'Something else', callback_data: 'adv:else' }]]) } });
}

/* one advisor turn: the customer said `text` */
async function turn(chat, user, text, st) {
  if (limited('adv:' + chat, 40, 10 * 60e3)) { await tg('sendMessage', { chat_id: chat, text: 'That is a lot of messages. Please wait a few minutes, or write what you need here and Nahom will reply.' }); return; }
  text = clean(text, 400);
  if (!st.first) st.first = text;
  st.msgs.push({ role: 'user', text }); st.msgs = st.msgs.slice(-12);
  tg('sendChatAction', { chat_id: chat, action: 'typing' });
  const r = await adv.run({ key: process.env.GEMINI_API_KEY, messages: st.msgs, known: st.known, asked: st.asked, ms: 6000 });
  if (!r.ok) {   /* the smart questions are resting: Nahom answers as usual */
    sessions.delete(chat);
    await tg('sendMessage', { chat_id: chat, text: 'My smart questions are resting right now. Write what you need here and Nahom will reply.' });
    await pass(chat, user, st.first && st.first !== text ? st.first + ' / ' + text : text);
    return;
  }
  st.known = r.known || st.known;
  if (r.off) {   /* a general question: Nahom answers it, then we carry on */
    st.msgs.pop(); keep(chat, st);
    await pass(chat, user, text);
    await tg('sendMessage', { chat_id: chat, parse_mode: 'HTML', text: 'Good question. Nahom will answer it here. Shall we carry on choosing your plan?' + stateLink(st),
      reply_markup: { inline_keyboard: [[{ text: 'Carry on choosing my plan', callback_data: 'adv:cont' }], [{ text: 'Talk to Nahom', callback_data: 'adv:talk' }]] } });
    return;
  }
  if (r.plan != null) return recommend(chat, user, r, st);
  st.asked++; st.msgs.push({ role: 'bot', text: r.say }); keep(chat, st);
  const rows = r.options.map((o, i) => [{ text: o, callback_data: 'adv:o:' + i }]);
  if (st.asked >= 1) rows.push([{ text: 'Just recommend a plan', callback_data: 'adv:rec' }]);
  await tg('sendMessage', { chat_id: chat, parse_mode: 'HTML', text: esc(r.say) + stateLink(st), reply_markup: { inline_keyboard: rows } });
}

async function recommend(chat, user, r, st) {
  const pr = adv.price(r.plan, r.addons), p = pr.plan, rate = await getRate();
  const money = u => usd(u) + (rate ? ' (about ' + etb(u, rate) + ')' : '');
  const kv = ['business', 'goal', 'location', 'size', 'languages', 'payments', 'budget', 'timeline', 'notes'].filter(k => r.known && r.known[k]).map(k => k + ': ' + r.known[k]);
  const lines = [];
  if (r.say) lines.push(esc(r.say), '');
  lines.push('<b>Closest fit</b>', esc(p.br) + ', Level ' + p.l + ': <b>' + esc(p.n) + '</b>', usd(p.now) + (p.usd > p.now ? ' (list ' + usd(p.usd) + ')' : ''));
  if (r.why) lines.push('', esc(r.why));
  if (pr.items.length || pr.monthly.length) { lines.push('', '<b>Suggested add-ons</b>'); pr.items.forEach(a => lines.push('• ' + esc(a.n) + ' +' + usd(a.cost))); pr.monthly.forEach(a => lines.push('• ' + esc(a.n) + ' ' + usd(a.cost) + ' a month')); }
  lines.push('', 'Estimated total: <b>' + money(pr.total) + '</b>', (pr.off ? 'Launch discount included. ' : '') + 'The final price is always your fixed quote.' + (r.custom ? ' This is bigger than our standard plans, so Nahom will quote it after a short chat.' : ''));
  const note = ('From the helper chat. ' + kv.join('; ')).slice(0, 300);
  const url = SITE() + '/pricing.html?tg=1&q=' + p.i + ':1' + (r.addons.length ? ':' + r.addons.join(',') : '') + (kv.length ? '&n=' + encodeURIComponent(note) : '');
  sessions.delete(chat);
  await tg('sendMessage', { chat_id: chat, parse_mode: 'HTML', text: lines.join('\n'),
    reply_markup: { inline_keyboard: [[{ text: 'Customise with these', web_app: { url } }], [{ text: 'Talk to Nahom', callback_data: 'adv:talk' }], [{ text: 'Start over', callback_data: 'adv:go' }]] } });
  await tg('sendMessage', { chat_id: String(process.env.TELEGRAM_ADMIN_CHAT_ID || ''), parse_mode: 'HTML',
    text: '<b>Plan advisor</b>  #u' + chat + '\n' + esc(who(user)) + '\n\nThey said: ' + esc(st.first || '') + (kv.length ? '\nFacts: ' + esc(kv.join('; ')) : '') +
      '\nSuggested: ' + esc(p.br + ' L' + p.l + ' ' + p.n) + (pr.items.length ? ' + ' + esc(pr.items.map(a => a.n).join(', ')) : '') + '\nEstimate: ' + usd(pr.total) });
}

async function onCallback(cq) {
  const msg = cq.message, d = String(cq.data || '');
  if (!msg || !msg.chat || msg.chat.type !== 'private' || !/^adv:/.test(d)) return;
  const chat = String(msg.chat.id), user = cq.from || {};
  tg('answerCallbackQuery', { callback_query_id: cq.id });
  if (chat === String(process.env.TELEGRAM_ADMIN_CHAT_ID || '') || !keyOn()) return;
  const label = id => { for (const row of (msg.reply_markup && msg.reply_markup.inline_keyboard) || []) for (const b of row) if (b.callback_data === id) return b.text; return ''; };
  const settle = choice => tg('editMessageText', { chat_id: chat, message_id: msg.message_id, parse_mode: 'HTML', text: esc(String(msg.text || '').replace(/\u200b/g, '').trim()) + '\n\n<i>' + esc(choice) + '</i>', reply_markup: { inline_keyboard: [] } });
  const st = mine(chat) || readState(msg) || { known: {}, asked: 0, msgs: [], first: '' };
  if (d === 'adv:go') return startAdvisor(chat);
  if (d === 'adv:else') { await tg('editMessageReplyMarkup', { chat_id: chat, message_id: msg.message_id, reply_markup: { inline_keyboard: [] } }); keep(chat, { known: {}, asked: 0, msgs: [], first: '' }); await tg('sendMessage', { chat_id: chat, text: 'Go ahead and type it below.' }); return; }
  if (d === 'adv:talk') {
    sessions.delete(chat);
    await tg('sendMessage', { chat_id: chat, text: 'Write your message here and Nahom will reply.' });
    await tg('sendMessage', { chat_id: String(process.env.TELEGRAM_ADMIN_CHAT_ID || ''), parse_mode: 'HTML', text: '<b>Wants to talk</b>  #u' + chat + '\n' + esc(who(user)) });
    return;
  }
  if (d.startsWith('adv:s:')) { const i = +d.slice(6); if (!STARTERS[i]) return; await settle(STARTER_LABELS[i]); return turn(chat, user, STARTERS[i], { known: {}, asked: 0, msgs: [], first: '' }); }
  if (d === 'adv:rec') { await settle('Just recommend a plan'); return turn(chat, user, 'Please recommend the best plan now with what you know.', st); }
  if (d === 'adv:cont') { await settle('Carry on choosing my plan'); return turn(chat, user, 'Let us carry on choosing my plan.', st); }
  if (d.startsWith('adv:o:')) { const t = label(d); if (!t) return; await settle(t); return turn(chat, user, t, st); }
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'POST') return send(res, 405, { ok: false });
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || req.headers['x-telegram-bot-api-secret-token'] !== secret) return send(res, 401, { ok: false });
  let u = req.body; if (typeof u === 'string') { try { u = JSON.parse(u); } catch (e) { u = null; } }
  if (u && u.update_id != null) { if (seen.includes(u.update_id)) return send(res); seen.push(u.update_id); if (seen.length > 300) seen.shift(); }
  if (u && u.callback_query) { await onCallback(u.callback_query); return send(res); }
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
    sessions.delete(from);
    const rows = [[{ text: 'Get a price', web_app: { url: SITE() + '/pricing.html?tg=1' } }]];
    if (keyOn()) rows.push([{ text: 'Find my plan', callback_data: 'adv:go' }]);
    await tg('sendMessage', { chat_id: from, text: keyOn() ? GREETING : GREETING_PLAIN, reply_markup: { inline_keyboard: rows } });
    return send(res);
  }
  if (keyOn() && text && !/^\//.test(text) && (mine(from) || adv.wantsBuild(text))) { await turn(from, m.from, text, mine(from) || { known: {}, asked: 0, msgs: [], first: '' }); return send(res); }
  await pass(from, m.from, text, m);
  if (!limited('ack:' + from, 1, 60 * 60e3)) await tg('sendMessage', { chat_id: from, text: THANKS });
  return send(res);
};
