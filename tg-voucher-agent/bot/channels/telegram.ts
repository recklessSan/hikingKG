import { defineChannel, POST, sharedSecretAuth } from "@grok/agent-sdk/channels";
import * as z from "zod/v4";

export default defineChannel({
  auth: [
    sharedSecretAuth({
      header: "X-Telegram-Bot-Api-Secret-Token",
      secret: "TELEGRAM_WEBHOOK_SECRET",
    }),
  ],
  routes: [
    POST("/webhook", {
      description: "Telegram Bot API webhook",
      bodySchema: z.unknown(),
      handler: async (_request, { callTool, waitUntil, body }) => {
        waitUntil(callTool("handle_telegram_update", { update: body }));
        return new Response(null, { status: 202 });
      },
    }),
  ],
});
