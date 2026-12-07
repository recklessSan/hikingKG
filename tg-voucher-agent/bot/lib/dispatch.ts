import { deliver, type Outbound } from "./telegram.js";
import { handleCallback, handleMessage, markSeen, rememberPromptMessage, type KvStore } from "./wizard.js";

type TelegramChat = { id?: number };
type TelegramUser = { id?: number };
type TelegramMessage = { message_id?: number; chat?: TelegramChat; text?: string };
type TelegramCallback = {
  id?: string;
  data?: string;
  from?: TelegramUser;
  message?: TelegramMessage;
};
type TelegramUpdate = {
  update_id?: number;
  message?: TelegramMessage;
  callback_query?: TelegramCallback;
};

function asUpdate(raw: unknown): TelegramUpdate {
  return raw && typeof raw === "object" ? (raw as TelegramUpdate) : {};
}

export async function dispatchTelegramUpdate(
  kv: KvStore,
  raw: unknown,
): Promise<{
  handled: boolean;
  duplicate: boolean;
  actions: Outbound[];
  sent: number;
  skipped: string | null;
}> {
  const update = asUpdate(raw);
  const updateId = typeof update.update_id === "number" ? update.update_id : null;
  if (updateId != null) {
    const fresh = await markSeen(kv, updateId);
    if (!fresh) {
      return { handled: true, duplicate: true, actions: [], sent: 0, skipped: null };
    }
  }

  let actions: Outbound[] = [];
  let chatId: number | undefined;
  if (update.callback_query) {
    const q = update.callback_query;
    chatId = q.message?.chat?.id ?? q.from?.id;
    if (typeof chatId === "number" && typeof q.id === "string") {
      const messageId = typeof q.message?.message_id === "number" ? q.message.message_id : undefined;
      actions = await handleCallback(kv, chatId, q.data ?? "", q.id, messageId);
    }
  } else if (update.message) {
    chatId = update.message.chat?.id;
    if (typeof chatId === "number") {
      actions = await handleMessage(kv, chatId, update.message.text ?? "");
    }
  }

  const delivery = await deliver(actions);
  if (typeof chatId === "number" && delivery.promptMessageId != null) {
    await rememberPromptMessage(kv, chatId, delivery.promptMessageId);
  }
  return {
    handled: true,
    duplicate: false,
    actions,
    sent: delivery.sent,
    skipped: delivery.skipped,
  };
}
