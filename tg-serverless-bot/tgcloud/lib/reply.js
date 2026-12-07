import { api } from 'sdk';

/** Send a text message to a chat. Shared by handlers. */
export async function reply(chatId, text) {
  return api.sendMessage({ chat_id: chatId, text });
}
