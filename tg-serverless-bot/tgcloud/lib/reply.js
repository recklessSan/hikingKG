import { api, InputFile } from 'sdk';

export async function reply(chatId, text, extra = {}) {
  return api.sendMessage({
    chat_id: chatId,
    text,
    disable_web_page_preview: true,
    ...extra,
  });
}

export function buttons(rows) {
  return { inline_keyboard: rows };
}

export async function sendHtmlDocument(chatId, filename, html) {
  const bytes = new TextEncoder().encode(html);
  return api.sendDocument({
    chat_id: chatId,
    document: new InputFile(bytes, filename, { type: 'text/html' }),
    caption: 'Tour voucher (HTML file — open or print)',
  });
}
