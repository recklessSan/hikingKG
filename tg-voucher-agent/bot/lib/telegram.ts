export type InlineKeyboard = {
  inline_keyboard: { text: string; callback_data?: string; url?: string }[][];
};

export type Outbound =
  | {
      type: "message";
      chatId: number;
      text: string;
      parseMode?: "HTML";
      replyMarkup?: InlineKeyboard;
    }
  | {
      type: "document";
      chatId: number;
      filename: string;
      bytes: Uint8Array;
      mimeType: string;
      caption: string;
    }
  | { type: "answerCallback"; callbackQueryId: string; text?: string }
  | {
      type: "editMarkup";
      chatId: number;
      messageId: number;
      replyMarkup: InlineKeyboard;
    };

function botToken(): string {
  return (process.env.TELEGRAM_BOT_TOKEN ?? "").trim();
}

export function telegramTokenConfigured(): boolean {
  return botToken().length > 0;
}

function apiUrl(method: string): string {
  return `https://api.telegram.org/bot${botToken()}/${method}`;
}

function telegramDescription(data: unknown): string {
  if (data && typeof data === "object" && "description" in data) {
    return String((data as { description?: unknown }).description ?? "");
  }
  return "";
}

async function callJson(method: string, payload: Record<string, unknown>): Promise<unknown> {
  const res = await fetch(apiUrl(method), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const desc = telegramDescription(data);
    if (method === "editMessageReplyMarkup" && desc.includes("message is not modified")) {
      return data;
    }
    throw new Error(`Telegram ${method} failed (${res.status})`);
  }
  return data;
}

export async function deliver(actions: Outbound[]): Promise<{ sent: number; skipped: string | null }> {
  if (!telegramTokenConfigured()) {
    return { sent: 0, skipped: "TELEGRAM_BOT_TOKEN is not set" };
  }
  let sent = 0;
  for (const action of actions) {
    if (action.type === "message") {
      await callJson("sendMessage", {
        chat_id: action.chatId,
        text: action.text,
        parse_mode: action.parseMode,
        disable_web_page_preview: true,
        reply_markup: action.replyMarkup,
      });
      sent += 1;
    } else if (action.type === "document") {
      const form = new FormData();
      form.set("chat_id", String(action.chatId));
      form.set("caption", action.caption);
      form.set(
        "document",
        new Blob([action.bytes], { type: action.mimeType }),
        action.filename,
      );
      const res = await fetch(apiUrl("sendDocument"), { method: "POST", body: form });
      if (!res.ok) throw new Error(`Telegram sendDocument failed (${res.status})`);
      sent += 1;
    } else if (action.type === "editMarkup") {
      await callJson("editMessageReplyMarkup", {
        chat_id: action.chatId,
        message_id: action.messageId,
        reply_markup: action.replyMarkup,
      });
      sent += 1;
    } else {
      await callJson("answerCallbackQuery", {
        callback_query_id: action.callbackQueryId,
        text: action.text,
      });
      sent += 1;
    }
  }
  return { sent, skipped: null };
}
