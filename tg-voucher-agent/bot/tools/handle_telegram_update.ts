import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { dispatchTelegramUpdate } from "../lib/dispatch.js";
import type { KvStore } from "../lib/wizard.js";

export default defineTool({
  description:
    "Internal. Process one Telegram Bot API Update (message or callback_query). Used by the webhook channel. Chat users should call preview_voucher instead.",
  execution: "server",
  effect: "idempotent",
  inputSchema: z.object({
    update: z.unknown(),
  }),
  async execute({ update }, ctx) {
    const result = await dispatchTelegramUpdate(ctx.host.kv as KvStore, update);
    return {
      handled: result.handled,
      duplicate: result.duplicate,
      sent: result.sent,
      skipped: result.skipped,
      actionCount: result.actions.length,
      actions: result.actions.map((action) =>
        action.type === "document"
          ? { type: "document", filename: action.filename }
          : action.type === "message" || action.type === "prompt"
            ? { type: action.type, chatId: action.chatId, text: action.text.slice(0, 200) }
            : { type: action.type },
      ),
    };
  },
});
