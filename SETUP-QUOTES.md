# Sending quotes: Telegram bot, Mini App and email

## What happens when someone presses "Send now"

1. The quote builder posts the estimate to `/api/quote` on your own site.
2. Your Telegram bot messages you the estimate (name, contact details and the full summary), with an "Open @username" button when they gave one.
3. A copy goes to your email too, if you set `ADMIN_EMAIL`.
4. If the visitor gave an email, they get an automatic reply: "Thanks for contacting us! We will be in touch soon with your price and all the details." plus a line asking them to check spam and mark it "Not spam".
5. If the page was opened inside Telegram (the Mini App), the bot also thanks them in Telegram, and you can answer them from the bot (see below).

If nothing is set up, or Telegram and email both fail, the page says so and shows the old "send it yourself" options (copy and paste, email app, and so on). Nothing breaks.

## Environment variables (Vercel, Settings, Environment Variables)

| Name | What it is | Needed for |
|---|---|---|
| `TELEGRAM_BOT_TOKEN` | The token BotFather gives you | Telegram |
| `TELEGRAM_ADMIN_CHAT_ID` | The chat id of the Telegram account that should receive requests | Telegram |
| `TELEGRAM_WEBHOOK_SECRET` | A random string you make up (letters, digits, `_` and `-`) | Replying from the bot |
| `SITE_URL` | `https://nigat.us.ci` (optional, this is the default) | Mini App button |
| `BREVO_API_KEY` | Brevo API key (not the SMTP key) | Email |
| `MAIL_FROM` | `contact@nigat.us.ci` (a sender you verified in Brevo) | Email |
| `MAIL_FROM_NAME` | `Nigat` (optional) | Email |
| `ADMIN_EMAIL` | Where you want a copy of each request. Optional when Telegram is set up, required if you use email without Telegram | Email copy to you |

Each part is optional. Telegram alone works, email alone works, or both.

## 1. Make the bot

1. In Telegram, open @BotFather, send `/newbot`, pick a name and a username that ends in `bot`. Do this from the account you want to own the bot (for example @nigat_dev). Copy the token into `TELEGRAM_BOT_TOKEN`.
2. Open your new bot, press Start and send any message from the account that should receive the requests.
3. In a browser open `https://api.telegram.org/bot<TOKEN>/getUpdates`. Find `"chat":{"id":123456789` and put that number in `TELEGRAM_ADMIN_CHAT_ID`. Do this before step 4: once a webhook is set, `getUpdates` stops working.
4. Redeploy so the variables are live.

At this point "Send now" already reaches you in Telegram.

## 2. Let the bot answer people and open the Mini App

Pick a random `TELEGRAM_WEBHOOK_SECRET`, redeploy, then run (replace the two parts in angle brackets):

```
curl "https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://nigat.us.ci/api/telegram&secret_token=<TELEGRAM_WEBHOOK_SECRET>"
```

Then give the bot a menu button that opens the quote builder inside Telegram:

```
curl -X POST "https://api.telegram.org/bot<TOKEN>/setChatMenuButton" -H "content-type: application/json" -d '{"menu_button":{"type":"web_app","text":"Get a price","web_app":{"url":"https://nigat.us.ci/pricing.html?tg=1"}}}'
```

What this gives you:

- `/start` makes the bot greet the person with a "Get a price" button that opens the prices and quote builder as a Mini App.
- Inside Telegram the builder fills in the person's name, hides the contact fields and the copy-and-paste options, and sends the estimate straight to you. Telegram's signed login data is checked on the server, so nobody can pretend to be someone else.
- Anything a person writes to the bot arrives in your chat tagged `#u<their id>`. Reply to that message and the bot passes your answer back to them. Nothing is stored: the id travels in the message text.

## 3. Email: what ImprovMX and Brevo each do

They do different jobs, so you do not have to choose one.

- ImprovMX receives mail for `contact@nigat.us.ci` and forwards it to your Gmail. It cannot send.
- Brevo sends mail. It is not an inbox and does not forward. Use it for the automatic reply above, and so Gmail can send as `contact@nigat.us.ci` (this is the part that was failing).

So keep ImprovMX for receiving (its MX records stay) and add Brevo for sending.

### Set up Brevo

1. Create a Brevo account. In Senders, Domains and Dedicated IPs, add the domain `nigat.us.ci` and add the DNS records Brevo shows you (a DKIM record, a verification code and a DMARC record). Wait until Brevo says the domain is authenticated.
2. Make an API key (SMTP and API page) and put it in `BREVO_API_KEY`. Set `MAIL_FROM` to `contact@nigat.us.ci`.
3. A domain can have only one SPF record. Keep your current one (the one ImprovMX gave you). Add Brevo's include to it only if Brevo asks for it.
4. For Gmail's "Send mail as": Gmail, Settings, Accounts, "Add another email address", then use Brevo's SMTP details (server `smtp-relay.brevo.com`, port 587, the SMTP login and an SMTP key from Brevo's SMTP page). Check Brevo's page for the current values.

### An automatic reply for people who email you directly

The form's auto-reply only works for people who use "Send now". Someone who emails `contact@nigat.us.ci` from their own mail app is not covered, because forwarding cannot reply. The simple fix is Gmail's own vacation responder: Gmail, Settings, See all settings, General, Vacation responder.

- Subject: `Thanks for contacting Nigat`
- Message: `Thanks for contacting us! We will be in touch soon with your price and all the details. If this message landed in your spam folder, please mark it as "Not spam" so our next messages reach you.`
- Leave "Only send a response to people in my Contacts" off. Gmail answers each sender at most once every few days.

## Spam and abuse

- Anything that sends an automatic email to an address typed by a stranger can be abused. The reply is fixed text, so it carries nothing the visitor wrote except their first name. There is a hidden trap field, a limit of 6 requests per 10 minutes per visitor and 2 replies per hour per email address. These limits live in memory and reset when the function restarts.
- If you ever see abuse, add Cloudflare Turnstile or hCaptcha to the form before it grows.
- Keep the bot token secret. If it leaks, make a new one with `/revoke` in BotFather and update the variable.
- Telegram, Brevo and the site address are never shown to visitors, only the result.

## Quick test list

1. Press "Send now" with only an email. You should get a Telegram message from the bot and an email with the thank-you.
2. Open the bot, press Start, tap "Get a price". The builder opens inside Telegram with your name filled in.
3. Send a normal message to the bot from another account. It should reach you tagged `#u...`. Reply to it, and the other account should receive your answer.
4. Turn off an environment variable and check the page shows the "send it yourself" options.
