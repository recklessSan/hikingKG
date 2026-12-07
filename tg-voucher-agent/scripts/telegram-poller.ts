import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { dispatchTelegramUpdate } from "../bot/lib/dispatch.js";
import { createFileKv } from "../bot/lib/file-kv.js";
import { telegramTokenConfigured } from "../bot/lib/telegram.js";

const STATE_PATH = process.env.STATE_PATH ?? "/data/kv.json";
const PORT = Number(process.env.PORT ?? "8080");
const MODE = (process.env.MODE ?? "poll").toLowerCase();
const OFFSET_KEY = "tg:poll:offset";

function token(): string {
  return (process.env.TELEGRAM_BOT_TOKEN ?? "").trim();
}

function apiUrl(method: string): string {
  return `https://api.telegram.org/bot${token()}/${method}`;
}

async function telegramJson(method: string, payload: Record<string, unknown> = {}): Promise<unknown> {
  const res = await fetch(apiUrl(method), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const desc =
      data && typeof data === "object" && "description" in data
        ? String((data as { description?: unknown }).description)
        : res.statusText;
    throw new Error(`Telegram ${method} failed (${res.status}): ${desc}`);
  }
  return data;
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}

function send(res: ServerResponse, status: number, body: string, type = "text/plain; charset=utf-8"): void {
  res.writeHead(status, { "content-type": type });
  res.end(body);
}

async function main(): Promise<void> {
  const hasToken = telegramTokenConfigured();
  const kv = createFileKv(STATE_PATH);
  const health = hasToken
    ? `marlin-voucher-bot mode=${MODE} token=set\n`
    : `marlin-voucher-bot mode=${MODE} token=missing\n`;

  const server = createServer(async (req, res) => {
    const url = req.url ?? "/";
    if (req.method === "GET" && (url === "/" || url === "/health")) {
      send(res, 200, health);
      return;
    }
    if (MODE === "webhook" && req.method === "POST" && url === "/webhook") {
      try {
        const raw = JSON.parse(await readBody(req)) as unknown;
        await dispatchTelegramUpdate(kv, raw);
        send(res, 200, "ok");
      } catch (err) {
        console.error(err);
        send(res, 200, "ok");
      }
      return;
    }
    send(res, 404, "not found");
  });

  await new Promise<void>((resolve) => {
    server.listen(PORT, "0.0.0.0", () => resolve());
  });
  console.log(`health on :${PORT}  mode=${MODE} token=${hasToken ? "set" : "missing"}`);

  if (!hasToken) {
    console.error("TELEGRAM_BOT_TOKEN is not set. Put it in .env (not git) and recreate the container to poll.");
    return;
  }

  if (MODE === "webhook") {
    console.log("webhook listening on POST /webhook (setWebhook the published URL)");
    return;
  }

  await telegramJson("deleteWebhook", { drop_pending_updates: false });
  console.log("polling Telegram getUpdates (webhook cleared)");

  let offset = Number(await kv.get(OFFSET_KEY)) || 0;
  for (;;) {
    try {
      const data = (await telegramJson("getUpdates", {
        offset,
        timeout: 25,
        allowed_updates: ["message", "callback_query"],
      })) as { result?: unknown[] };
      const updates = Array.isArray(data.result) ? data.result : [];
      for (const update of updates) {
        const id =
          update && typeof update === "object" && "update_id" in update
            ? Number((update as { update_id?: unknown }).update_id)
            : NaN;
        await dispatchTelegramUpdate(kv, update);
        if (Number.isFinite(id)) {
          offset = id + 1;
          await kv.put(OFFSET_KEY, offset);
        }
      }
    } catch (err) {
      console.error(err);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
