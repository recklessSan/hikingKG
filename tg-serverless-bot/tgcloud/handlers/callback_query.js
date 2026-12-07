import { api } from 'sdk';
import { reply } from '../lib/reply.js';
import {
  startWizard,
  cancelWizard,
  confirmVoucher,
  useSuggestedTotal,
} from '../lib/flow.js';

export default async function (query) {
  const chatId = query.message?.chat?.id ?? query.from?.id;
  const data = query.data ?? '';

  await api.answerCallbackQuery({ callback_query_id: query.id });

  try {
    if (data === 'v:new') {
      await startWizard(chatId);
    } else if (data === 'v:cancel') {
      await cancelWizard(chatId);
    } else if (data === 'v:ok') {
      await confirmVoucher(chatId);
    } else if (data === 'v:sug') {
      await useSuggestedTotal(chatId);
    }
  } catch (err) {
    console.error(err);
    if (chatId) {
      await reply(chatId, 'Something went wrong. Try /new or /cancel.');
    }
  }
}
