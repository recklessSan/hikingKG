# Marlin Krabi tour voucher bot

Telegram Serverless bot that fills a **Tour Voucher** the same way as this Google Doc template:

https://docs.google.com/document/d/1t3yadVEKut9uLg2qA0peua0D94dz6nDopzGOY74VQCs/edit

Staff tap **New voucher**, answer one field at a time, then get the finished report in the chat (formatted message + HTML file to open or print).

This folder is independent of the hikingKG iOS app. Runtime code is plain JavaScript in Telegram’s V8 sandbox. Do **not** import npm packages from `tgcloud/` — only `sdk` and project modules.

**Telegram Serverless deploy has not been run.** Serverless is early access. `npx tgcloud push` cannot succeed until BotFather grants access and you log in with a CLI token.

While waiting, the same wizard is hosted as an Agent SDK webhook in `../tg-voucher-agent/`. Do not attach both Serverless and that webhook to the same bot at once.

## Why not Google Docs itself

The public template was read via Google’s export URL (no login). Filling a live Doc needs the Google Docs API and OAuth credentials. Those are not available as an npm library in the V8 isolate, and this repo must not contain Google secrets. The bot therefore **reproduces the template layout** (company header, booking lines, adult/child/infant prices, total) and sends it through Telegram.

Fixed text copied from the template: address, phones, email, `MARLIN KRABI CO.LTD`, Confirm by `Maew/Mariia`, Contact No.`+66878919969`, agency `Marlin Krabi CO.LTD (FAT CAT TOUR)`. Edit `tgcloud/lib/voucher.js` (`COMPANY`) if those should change. Child / Infant stay `-` unless you extend the wizard.

## Wizard fields (each voucher)

1. Voucher No.
2. Tour Program (tour name)
3. Customer (tourist name)
4. Hotel
5. Date service
6. Adults (number of people)
7. Price (THB)
8. Total (THB; button offers price × people)

Commands: `/start` `/new` `/cancel` `/help`

## Request BotFather access

1. Open [@BotFather](https://t.me/BotFather) in Telegram.
2. Create a bot (`/newbot`) or pick an existing one.
3. Open **Serverless** for that bot.
4. If you see **Get access to Serverless**, tap it. That sends the early-access request. Wait for BotFather to reply — there is no public SLA.
5. After approval, turn **Serverless** **on** for this bot. That unlocks handlers, the database, and CLI access.
6. Go to **Serverless → CLI Access → Access token**. Copy the CLI token (`app:<id> <secret>`). This is **not** the Bot API token from `/newbot` / `/token`. Do not paste either token into git, chat, or CI logs.

If the **Serverless** menu is missing, Telegram has not opened the feature for that bot yet. Request access if the button is there, then wait. Do not use the Bot API token with `tgcloud login`.

## Link and deploy (after access)

From this folder, with Node.js 18+:

```bash
npm install
npx tgcloud login      # paste the CLI access token; stored in gitignored .tgcloud/
npx tgcloud status
npx tgcloud push       # upload modules
npx tgcloud migrate    # create sessions + vouchers tables
```

Then open the bot, tap **New voucher**, fill the fields, and confirm.

Local try without publishing (still needs a valid CLI token):

```bash
npx tgcloud run handlers/message '{ chat: { id: 1 }, text: "/start" }'
npx tgcloud run handlers/message '{ chat: { id: 1 }, text: "/new" }'
npx tgcloud run handlers/callback_query '{ id: "1", from: { id: 1 }, message: { chat: { id: 1 } }, data: "v:new" }'
```

CI can set `TGCLOUD_TOKEN` instead of `login`. Never commit `.tgcloud/` or tokens.

## Layout

```
tgcloud/
├─ handlers/message.js          # /start /new /cancel + wizard answers
├─ handlers/callback_query.js   # New voucher / Send report / suggested total
├─ endpoints/                   # Mini App HTTP functions (unused)
├─ lib/voucher.js               # template labels + HTML/Telegram layout
├─ lib/flow.js                  # conversation
├─ lib/session.js               # SQLite draft
├─ lib/reply.js
└─ schema.js                    # sessions + vouchers
tgcloud.jsonc
```

CLI is the local `@tgcloud/cli` devDependency (`npx tgcloud …`). Docs: https://core.telegram.org/bots/serverless/

## What you must do

| You | Not in this repo |
| --- | --- |
| Request Serverless early access in BotFather | Invented tokens |
| Turn Serverless on after approval | `npx tgcloud push` until access exists |
| Create/choose a bot, copy the **CLI** token, run `npx tgcloud login` | Bot API token or Google OAuth in git |
| `push` then `migrate`, then `/new` through the wizard | Live Google Doc writes |
