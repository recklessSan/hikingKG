# Telegram Serverless smoke bot

Small bot for [Telegram Serverless](https://core.telegram.org/bots/serverless/): `/start` greets, any other message is echoed, and a per-chat counter is stored in the built-in SQLite database.

This folder is independent of the hikingKG iOS app. Runtime code is plain JavaScript in Telegram’s V8 sandbox. Do **not** import npm packages from `tgcloud/` — only `sdk` and project modules.

**Deploy has not been run.** Serverless is early access. `npx tgcloud push` cannot succeed until BotFather grants access and you log in with a CLI token.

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
npx tgcloud migrate    # create the counters table
```

Then open the bot in Telegram and send `/start`, then any text.

Local try without publishing (still needs a valid CLI token):

```bash
npx tgcloud run handlers/message '{ chat: { id: 1 }, text: "/start" }'
npx tgcloud run handlers/message '{ chat: { id: 1 }, text: "hello" }'
```

CI can set `TGCLOUD_TOKEN` instead of `login`. Never commit `.tgcloud/` or tokens.

## Layout

```
tgcloud/
├─ handlers/message.js   # /start + echo
├─ endpoints/            # Mini App HTTP functions (empty; add with npx tgcloud add)
├─ lib/reply.js          # shared sendMessage helper
└─ schema.js             # counters table (official quick-demo schema)
tgcloud.jsonc            # project config
```

CLI is the local `@tgcloud/cli` devDependency (`npx tgcloud …`). Docs: https://core.telegram.org/bots/serverless/

## What you must do

| You | Not in this repo |
| --- | --- |
| Request Serverless early access in BotFather | Invented tokens |
| Turn Serverless on after approval | `npx tgcloud push` until access exists |
| Create/choose a bot, copy the **CLI** token, run `npx tgcloud login` | Bot API token in git |
| `push` then `migrate`, then smoke-test `/start` and echo | Secrets in `.env` files committed here |
