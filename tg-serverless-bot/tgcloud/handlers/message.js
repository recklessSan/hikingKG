import {
  sendMenu,
  startWizard,
  cancelWizard,
  handleAnswer,
  helpText,
  promptStep,
  sendPreview,
} from '../lib/flow.js';
import { reply } from '../lib/reply.js';
import { loadSession } from '../lib/session.js';
import { stepById } from '../lib/voucher.js';

function commandName(text) {
  if (typeof text !== 'string' || !text.startsWith('/')) return null;
  const token = text.split(/\s+/)[0];
  return token.split('@')[0].toLowerCase();
}

export default async function (message) {
  const chatId = message.chat.id;
  const text = message.text ?? '';
  const cmd = commandName(text);

  if (cmd === '/start') {
    const session = await loadSession(chatId);
    if (session?.step === 'preview') {
      await sendPreview(chatId, session.draft ?? {});
      return;
    }
    if (session && stepById(session.step)) {
      await reply(
        chatId,
        'A voucher is already in progress. Send the next field, /cancel, or /new to restart.',
      );
      await promptStep(chatId, session.step, session.draft ?? {});
      return;
    }
    await sendMenu(chatId);
    return;
  }

  if (cmd === '/help') {
    await reply(chatId, helpText());
    return;
  }

  if (cmd === '/new') {
    await startWizard(chatId);
    return;
  }

  if (cmd === '/cancel') {
    await cancelWizard(chatId);
    return;
  }

  if (cmd) {
    await reply(chatId, 'Unknown command. Use /new, /cancel, or /help.');
    return;
  }

  if (!text) {
    await reply(chatId, 'Please send text for this field, or /cancel.');
    return;
  }

  await handleAnswer(chatId, text);
}
