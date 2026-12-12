/* The bot's webhook: Telegram posts every message sent to the bot here. It lets the bot
     - greet people and open the quote builder as a Mini App (/start),
     - pass what customers write to you, tagged #u<their id>,
     - send your reply back when you answer one of those messages (reply to the message that carries the tag),
   - run the smart plan advisor (the same one as on the website) when a customer taps Find my plan or writes what they want to build.
   Nothing is stored for good: the customer's id travels inside the message text you receive, and the advisor keeps what it has learned in memory
   for a while and also inside a hidden link in its own message, so a tap on one of its buttons still works after the function restarts. */
const { esc, clean, limited, tg, SITE } = require('./_util');
const adv = require('./_advisor');
const llm = require('./_llm');
const KB = require('./_kb');

const GREETING = 'Hi! I am the Nigat bot. Ask me anything about plans, prices or how it works, tap Find my plan and I will ask a few quick questions, or tap Get a price to build an estimate. For anything important, Nigat answers himself.';
const GREETING_PLAIN = 'Hi! I am the Nigat bot. Tap the button to build a price estimate, or just write your question here and Nigat will reply.';
const THANKS = 'Thanks for contacting us! We will be in touch soon with your price and all the details.';
const send = (res, code, obj) => res.status(code || 200).send(JSON.stringify(obj || { ok: true }));

const STARTERS = ['I want a website for my business', 'I want an online store', 'I want a Telegram bot'];
const STARTER_LABELS = ['A website for my business', 'An online store', 'A Telegram bot'];
const sessions = new Map();   /* chat id -> { known, asked, msgs, first, t } */
const seen = [];              /* update ids already handled, because Telegram resends an update when we answer too slowly */
const usd = n => '$' + Math.round(n).toLocaleString('en-US');
const keyOn = () => llm.order().length > 0;   /* some AI provider is set up (Groq and/or Gemini) */
/* the bot's own limits, separate from the website's: TELEGRAM_AI_DAILY_CAP AI replies a day in total (default 400) and TELEGRAM_AI_PER_HOUR per person (default 30) */
const aiDay = { d: '', n: 0 };
function aiAllowed(chat) {
  const today = new Date().toISOString().slice(0, 10);
  if (aiDay.d !== today) { aiDay.d = today; aiDay.n = 0; }
  if (aiDay.n >= (+process.env.TELEGRAM_AI_DAILY_CAP || 400)) return false;
  return !limited('ai:' + chat, +process.env.TELEGRAM_AI_PER_HOUR || 30, 60 * 60e3);
}
const talk = new Map();   /* chat id -> recent questions and answers, for follow-up questions */
const TG_NOTE = '\nYou are replying inside Telegram. Use plain text with no markdown, keep it under 700 characters, and for a price for something specific suggest the Find my plan button.';
const tidy = t => String(t || '').replace(/\*\*|__|`+/g, '').replace(/^#+\s*/gm, '').replace(/^\s*[-*]\s+/gm, '\u2022 ').replace(/\n{3,}/g, '\n\n').trim().slice(0, 1500);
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
async function pass(from, user, text, m, botReply) {
  const admin = String(process.env.TELEGRAM_ADMIN_CHAT_ID || '');
  if (from === admin) return;   /* you testing the bot: nothing to pass on to yourself */
  await tg('sendMessage', { chat_id: admin, parse_mode: 'HTML', text: '<b>Message</b>  #u' + from + '\n' + esc(who(user)) + (text ? '\n\n' + esc(text) : '') + (botReply ? '\n\n<i>Bot replied:</i> ' + esc(botReply.slice(0, 500)) : '') });
  if (!text && m) await tg('copyMessage', { chat_id: admin, from_chat_id: from, message_id: m.message_id });
}

async function startAdvisor(chat) {
  keep(chat, { known: {}, asked: 0, msgs: [], first: '' });
  await tg('sendMessage', { chat_id: chat, text: 'Tell me what you would like to build, in your own words, or tap one. I will only ask what I still need.',
    reply_markup: { inline_keyboard: STARTER_LABELS.map((t, i) => [{ text: t, callback_data: 'adv:s:' + i }]).concat([[{ text: 'Something else', callback_data: 'adv:else' }]]) } });
}

/* one advisor turn: the customer said `text` */
async function turn(chat, user, text, st) {
  if (!aiAllowed(chat)) { await tg('sendMessage', { chat_id: chat, text: 'I have reached my limit for now. Write what you need here and Nigat will reply.' }); await pass(chat, user, text); return; }
  text = clean(text, 400);
  if (!st.first) st.first = text;
  st.msgs.push({ role: 'user', text }); st.msgs = st.msgs.slice(-12);
  const typing = tg('sendChatAction', { chat_id: chat, action: 'typing' });
  const r = await adv.run({ complete: llm.makeComplete('advise'), messages: st.msgs, known: st.known, asked: st.asked, ms: 6000 });
  await typing;
  if (!r.ok) {   /* the smart questions are resting: Nigat answers as usual */
    sessions.delete(chat);
    await tg('sendMessage', { chat_id: chat, text: 'My smart questions are resting right now. Write what you need here and Nigat will reply.' });
    await pass(chat, user, st.first && st.first !== text ? st.first + ' / ' + text : text);
    return;
  }
  aiDay.n++; st.known = r.known || st.known;
  if (r.off) {   /* a general question in the middle of choosing a plan: answer it, then offer to carry on */
    st.msgs.pop(); keep(chat, st);
    const done = await answer(chat, user, text, null, false);
    if (!done) await pass(chat, user, text);
    await tg('sendMessage', { chat_id: chat, parse_mode: 'HTML', text: (done ? 'Shall we carry on choosing your plan?' : 'Good question. Nigat will answer it here. Shall we carry on choosing your plan?') + stateLink(st),
      reply_markup: { inline_keyboard: [[{ text: 'Carry on choosing my plan', callback_data: 'adv:cont' }], [{ text: 'Talk to Nigat', callback_data: 'adv:talk' }]] } });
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
  lines.push('', 'Estimated total: <b>' + money(pr.total) + '</b>', (pr.off ? 'Launch discount included. ' : '') + 'The final price is always your fixed quote.' + (r.custom ? ' This is bigger than our standard plans, so Nigat will quote it after a short chat.' : ''));
  const note = ('From the helper chat. ' + kv.join('; ')).slice(0, 300);
  const url = SITE() + '/pricing.html?tg=1&q=' + p.i + ':1' + (r.addons.length ? ':' + r.addons.join(',') : '') + (kv.length ? '&n=' + encodeURIComponent(note) : '');
  sessions.delete(chat);
  await tg('sendMessage', { chat_id: chat, parse_mode: 'HTML', text: lines.join('\n'),
    reply_markup: { inline_keyboard: [[{ text: 'Customise with these', web_app: { url } }], [{ text: 'Talk to Nigat', callback_data: 'adv:talk' }], [{ text: 'Start over', callback_data: 'adv:go' }]] } });
  await tg('sendMessage', { chat_id: String(process.env.TELEGRAM_ADMIN_CHAT_ID || ''), parse_mode: 'HTML',
    text: '<b>Plan advisor</b>  #u' + chat + '\n' + esc(who(user)) + '\n\nThey said: ' + esc(st.first || '') + (kv.length ? '\nFacts: ' + esc(kv.join('; ')) : '') +
      '\nSuggested: ' + esc(p.br + ' L' + p.l + ' ' + p.n) + (pr.items.length ? ' + ' + esc(pr.items.map(a => a.n).join(', ')) : '') + '\nEstimate: ' + usd(pr.total) });
}

/* a general question: the bot answers it with AI (Groq first), and you still see it, with the bot's answer, so you can follow up */
async function answer(chat, user, text, m, buttons) {
  if (!keyOn() || !aiAllowed(chat)) return false;
  const h = talk.get(chat) && Date.now() - talk.get(chat).t < 30 * 60e3 ? talk.get(chat) : { turns: [], t: 0 };
  h.turns.push({ role: 'user', text: text.slice(0, 400) }); h.turns = h.turns.slice(-8);
  const contents = [];
  h.turns.forEach(t => { const role = t.role === 'bot' ? 'model' : 'user'; if (contents.length && contents[contents.length - 1].role === role) contents[contents.length - 1].parts[0].text += ' ' + t.text; else contents.push({ role, parts: [{ text: t.text }] }); });
  while (contents.length && contents[0].role !== 'user') contents.shift();
  const typing = tg('sendChatAction', { chat_id: chat, action: 'typing' });
  const r = await llm.complete('chat', KB.system + TG_NOTE, contents, 6000), reply = r.ok ? tidy(r.text) : '';
  await typing;
  if (!reply) { h.turns.pop(); return false; }
  aiDay.n++; h.turns.push({ role: 'bot', text: reply.slice(0, 400) }); h.t = Date.now(); talk.set(chat, h); if (talk.size > 500) talk.delete(talk.keys().next().value);
  await tg('sendMessage', Object.assign({ chat_id: chat, text: reply }, buttons === false ? {} : { reply_markup: { inline_keyboard: [[{ text: 'Find my plan', callback_data: 'adv:go' }], [{ text: 'Talk to Nigat', callback_data: 'adv:talk' }]] } }));
  await pass(chat, user, text, m, reply);
  return true;
}

/* what a customer typed (or you, in /test): the plan advisor, an AI answer, or straight to you */
async function customer(from, user, text, m) {
  if (keyOn() && text && !/^\//.test(text)) {
    if (mine(from) || adv.wantsBuild(text)) { await turn(from, user, text, mine(from) || { known: {}, asked: 0, msgs: [], first: '' }); return; }
    if (await answer(from, user, text, m)) return;
  }
  await pass(from, user, text, m);
  if (from !== String(process.env.TELEGRAM_ADMIN_CHAT_ID || '') && !limited('ack:' + from, 1, 60 * 60e3)) await tg('sendMessage', { chat_id: from, text: THANKS });
}

async function onCallback(cq) {
  const wait = [];
  try { await onCallbackWork(cq, wait); } finally { await Promise.all(wait); }
}
async function onCallbackWork(cq, wait) {
  const msg = cq.message, d = String(cq.data || '');
  if (!msg || !msg.chat || msg.chat.type !== 'private' || !/^adv:/.test(d)) return;
  const chat = String(msg.chat.id), user = cq.from || {};
  wait.push(tg('answerCallbackQuery', { callback_query_id: cq.id }));   /* stops the button's spinner; runs alongside the work below */
  if (!keyOn()) return;
  const label = id => { for (const row of (msg.reply_markup && msg.reply_markup.inline_keyboard) || []) for (const b of row) if (b.callback_data === id) return b.text; return ''; };
  const settle = choice => tg('editMessageText', { chat_id: chat, message_id: msg.message_id, parse_mode: 'HTML', text: esc(String(msg.text || '').replace(/\u200b/g, '').trim()) + '\n\n<i>' + esc(choice) + '</i>', reply_markup: { inline_keyboard: [] } });
  const st = mine(chat) || readState(msg) || { known: {}, asked: 0, msgs: [], first: '' };
  if (d === 'adv:go') return startAdvisor(chat);
  if (d === 'adv:else') { await tg('editMessageReplyMarkup', { chat_id: chat, message_id: msg.message_id, reply_markup: { inline_keyboard: [] } }); keep(chat, { known: {}, asked: 0, msgs: [], first: '' }); await tg('sendMessage', { chat_id: chat, text: 'Go ahead and type it below.' }); return; }
  if (d === 'adv:talk') {
    sessions.delete(chat);
    await tg('sendMessage', { chat_id: chat, text: 'Write your message here and Nigat will reply.' });
    await tg('sendMessage', { chat_id: String(process.env.TELEGRAM_ADMIN_CHAT_ID || ''), parse_mode: 'HTML', text: '<b>Wants to talk</b>  #u' + chat + '\n' + esc(who(user)) });
    return;
  }
  if (d.startsWith('adv:s:')) { const i = +d.slice(6); if (!STARTERS[i]) return; return Promise.all([settle(STARTER_LABELS[i]), turn(chat, user, STARTERS[i], { known: {}, asked: 0, msgs: [], first: '' })]); }
  if (d === 'adv:rec') return Promise.all([settle('Just recommend a plan'), turn(chat, user, 'Please recommend the best plan now with what you know.', st)]);
  if (d === 'adv:cont') return Promise.all([settle('Carry on choosing my plan'), turn(chat, user, 'Let us carry on choosing my plan.', st)]);
  if (d.startsWith('adv:o:')) { const t = label(d); if (!t) return; return Promise.all([settle(t), turn(chat, user, t, st)]); }
}

async function handle(req, res) {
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
    /* /test: try the bot as a customer from your own account (the bot treats your account as the owner's inbox otherwise) */
    const tm = /^\/test(?:@\w+)?(?:\s+([\s\S]+))?$/i.exec(text);
    if (tm) {
      if (!keyOn()) await tg('sendMessage', { chat_id: admin, text: 'Test mode needs an AI key. Set GROQ_API_KEY (or GEMINI_API_KEY) in Vercel and redeploy.' });
      else if (!tm[1]) { await tg('sendMessage', { chat_id: admin, text: 'Test mode: you are playing a customer. Tap a button, describe what you would like to build, or ask a question.' }); await startAdvisor(admin); }
      else await customer(admin, m.from, clean(tm[1], 3000), m);
      return send(res);
    }
    if (mine(admin) && text && !m.reply_to_message && !/^\//.test(text)) { await turn(admin, m.from, text, mine(admin)); return send(res); }
    const quoted = m.reply_to_message ? String(m.reply_to_message.text || m.reply_to_message.caption || '') : '';
    const id = (quoted.match(/#u(\d{5,15})/) || [])[1];
    if (id && (m.text || m.caption)) {
      const r = await tg('sendMessage', { chat_id: id, text });
      await tg('sendMessage', { chat_id: admin, text: r.ok ? 'Sent.' : 'Could not send. The person may have blocked the bot, or never started it.', reply_to_message_id: m.message_id });
    } else if (id) {
      await tg('copyMessage', { chat_id: id, from_chat_id: admin, message_id: m.message_id });
    } else if (/^\/(start|help)/.test(text) || (text && !limited('adminhint', 1, 60 * 60e3))) {   /* plain text from your own account used to get no reply at all, so say why (once an hour) */
      await tg('sendMessage', { chat_id: admin, text: 'Quote requests and customer messages arrive here. To answer one, reply to that message (the one with the #u number) and I will pass your answer on.\n\nTo try the bot as a customer from this account, send /test.' });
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
  await customer(from, m.from, text, m);
  return send(res);
}

module.exports = async (req, res) => {
  try { await handle(req, res); }
  catch (e) {
    console.error('telegram handler failed:', e && e.stack || e);
    if (!res.headersSent) { try { res.status(200).send('{"ok":true}'); } catch (e2) {} }   /* answer 200 so Telegram does not resend the same update */
  }
};
