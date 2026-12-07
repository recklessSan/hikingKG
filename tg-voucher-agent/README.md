# Marlin Krabi tour voucher agent

Cursor-hosted Agent SDK wrapper for the same Tour Voucher wizard as `../tg-serverless-bot/`. Use this while Telegram Serverless is early access.

Template: https://docs.google.com/document/d/1t3yadVEKut9uLg2qA0peua0D94dz6nDopzGOY74VQCs/edit

Telegram POSTs Bot API updates to the custom channel. The wizard replies over `api.telegram.org`. Sessions live in `ctx.host.kv`. No Bot API token belongs in git.

## Secrets (fill in Cursor, not chat)

The agent reads:

| Name | What it is |
| --- | --- |
| `TELEGRAM_BOT_TOKEN` | BotFather **API** token (`/newbot` or `/token`). Not the Serverless CLI token. |
| `TELEGRAM_WEBHOOK_SECRET` | Random string you invent (`A–Z a–z 0–9 _ -`, 1–256 chars). Telegram sends it as `X-Telegram-Bot-Api-Secret-Token`. |

Add both in Cursor (app secrets / Deployed Agents). Do not paste them into chat or the repo.

## After deploy: setWebhook

Replace `WEBHOOK_URL` with the hosted URL from the deploy (path `/v1/channels/telegram/webhook`). Run this **on your machine**, using env vars — not in git:

```bash
export TELEGRAM_BOT_TOKEN='…'          # BotFather API token
export TELEGRAM_WEBHOOK_SECRET='…'     # same value bound in Cursor
export WEBHOOK_URL='https://HOST/v1/channels/telegram/webhook'

curl -sS "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/setWebhook" \
  -H 'content-type: application/json' \
  -d "{\"url\":\"${WEBHOOK_URL}\",\"secret_token\":\"${TELEGRAM_WEBHOOK_SECRET}\",\"allowed_updates\":[\"message\",\"callback_query\"]}"
```

Check: `curl -sS "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/getWebhookInfo"`

Then open the bot in Telegram, tap **New voucher**, fill the eight fields.

## Wizard fields

1. Voucher No.
2. Tour Program
3. Customer
4. Hotel
5. Date service
6. Adults
7. Price (THB)
8. Total (THB; button offers price × people)

Commands: `/start` `/new` `/cancel` `/help`

## Telegram Serverless (later)

The original V8 sandbox project is `../tg-serverless-bot/`. After BotFather grants Serverless, you can `npx tgcloud login` / `push` / `migrate` there instead. Do not point both Serverless and this webhook at the same bot at once.

## Local

```bash
cd tg-voucher-agent
npm install
npx @grok/agent-sdk@0.7.7 validate --dir .
npx tsc --noEmit -p .
npx @grok/agent-sdk@0.7.7 tool call preview_voucher --dir . --input '{"voucherNo":"15/732","tourName":"Hong Islands","touristName":"Anatolii","hotelName":"Green Haven Villas Krabi","serviceDate":"5/12/2026","people":1,"price":"1000","total":"1000"}'
npx @grok/agent-sdk@0.7.7 tool call handle_telegram_update --dir . --input "$(cat fixtures/telegram-start.json | python3 -c 'import json,sys; print(json.dumps({"update": json.load(sys.stdin)}))')"
```

`handle_telegram_update` without `TELEGRAM_BOT_TOKEN` still runs the wizard and reports `skipped`. It does not send Telegram messages.

Webhook locally (secret must match):

```bash
TELEGRAM_WEBHOOK_SECRET=dev npx @grok/agent-sdk@0.7.7 serve --dir . --dev
curl -sS -X POST http://127.0.0.1:3000/tg-voucher-agent/v1/channels/telegram/webhook \
  -H 'content-type: application/json' \
  -H 'X-Telegram-Bot-Api-Secret-Token: dev' \
  --data-binary @fixtures/telegram-start.json
```
