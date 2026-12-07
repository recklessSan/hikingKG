# Marlin Krabi tour voucher agent

Same Tour Voucher wizard as `../tg-serverless-bot/`. **Run it now with Docker** on your machine (polling). Cursor-hosted Agent SDK and Telegram Serverless are optional later.

Template: https://docs.google.com/document/d/1t3yadVEKut9uLg2qA0peua0D94dz6nDopzGOY74VQCs/edit

No Bot API token belongs in git.

## Run now (Docker on your laptop)

Container name: **`marlin-voucher-bot`**. It long-polls Telegram (`getUpdates`) and publishes health on port **8080**. Put the BotFather API token in a local `.env` — do not paste it in chat.

On a Mac with Docker Desktop (compose v2):

```bash
cd tg-voucher-agent
cp .env.example .env
# edit .env: set TELEGRAM_BOT_TOKEN (BotFather /newbot or /token)
docker compose up --build -d
curl -sS http://127.0.0.1:8080/health
```

Then in Telegram: open the bot → `/start` → **New voucher** (or send `/new`). The bot keeps **one wizard message**: it changes the heading for the current field and appends a running summary. Pick the tour, date on the calendar, and type Adult/Child/Infant counts and prices. The PDF is sent as soon as the last field is filled (no preview). Voucher No. is assigned automatically.

Logs: `docker logs -f marlin-voucher-bot`  
Stop: `docker compose down`

The poller calls `deleteWebhook` so a leftover Serverless/hosted webhook does not steal updates.

Without `TELEGRAM_BOT_TOKEN` the container still stays up (`/health` reports `token=missing`) and does not poll. Recreate after filling `.env`.

Without Docker, same process:

```bash
cd tg-voucher-agent
cp .env.example .env   # set TELEGRAM_BOT_TOKEN
npm install
set -a && . ./.env && set +a
STATE_PATH=./data/kv.json PORT=8080 npm run poll
```

## Secrets (Cursor hosting, optional)

The agent reads:

| Name | What it is |
| --- | --- |
| `TELEGRAM_BOT_TOKEN` | BotFather **API** token (`/newbot` or `/token`). Not the Serverless CLI token. |
| `TELEGRAM_WEBHOOK_SECRET` | Random string you invent (`A–Z a–z 0–9 _ -`, 1–256 chars). Telegram sends it as `X-Telegram-Bot-Api-Secret-Token`. |

Add both in Cursor (app secrets / Deployed Agents). Do not paste them into chat or the repo.

## After Cursor deploy: setWebhook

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

Then open the bot in Telegram, tap **New voucher**.

## Wizard fields

1. Tour Program (buttons; Hong Islands plus usual Marlin Krabi trips)
2. Customer
3. Hotel
4. Date service (calendar)
5. Passenger categories on the Google Doc: Adult, Child, Infant — toggle checkmarks on the same keyboard, then type each count and price
6. Total (THB; button offers the sum)

Voucher No. is `{yy}/{n}` from a SQLite counter (`/data/vouchers.sqlite`). After Total the bot sends a PDF that follows the template (Arial/Times, maroon `#642b62`, Marlin logo) — no preview step.

Commands: `/start` `/new` `/cancel` `/help`

## Telegram Serverless (later)

The original V8 sandbox project is `../tg-serverless-bot/`. After BotFather grants Serverless, you can `npx tgcloud login` / `push` / `migrate` there instead. Do not point both Serverless and this webhook at the same bot at once.

## Local

```bash
cd tg-voucher-agent
npm install
npx @grok/agent-sdk@0.7.7 validate --dir .
npx tsc --noEmit -p .
npx @grok/agent-sdk@0.7.7 tool call preview_voucher --dir . --input '{"voucherNo":"15/732","tourName":"Hong Islands","touristName":"Anatolii","hotelName":"Green Haven Villas Krabi","serviceDate":"5/12/2026","people":1,"price":"1000","children":0,"infants":0,"total":"1000"}'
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
