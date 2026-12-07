import { db } from 'sdk';
import { vouchers } from '../schema.js';
import { reply, buttons, sendHtmlDocument } from './reply.js';
import { loadSession, saveSession, clearSession } from './session.js';
import {
  COMPANY,
  STEPS,
  TEMPLATE_DOC,
  stepById,
  nextStepId,
  parseStep,
  suggestedTotal,
  formatTelegram,
  formatPrintHtml,
  htmlFilename,
} from './voucher.js';

export const START_TEXT =
  'Marlin Krabi tour voucher.\n\n' +
  'I fill the Tour Voucher the same way as the Google Doc template, then send the finished report here.\n' +
  'Google Docs is not written from this bot (no credentials in the sandbox).\n\n' +
  'Commands: /new  /cancel  /help';

const MENU = buttons([
  [{ text: 'New voucher', callback_data: 'v:new' }],
  [{ text: 'Template (Google Doc)', url: TEMPLATE_DOC }],
]);

const CANCEL_ROW = [{ text: 'Cancel', callback_data: 'v:cancel' }];

export async function sendMenu(chatId, text = START_TEXT) {
  await reply(chatId, text, { reply_markup: MENU });
}

export async function startWizard(chatId) {
  await saveSession(chatId, STEPS[0].id, {});
  await promptStep(chatId, STEPS[0].id, {});
}

export async function cancelWizard(chatId, note = 'Cancelled. Nothing was saved.') {
  await clearSession(chatId);
  await sendMenu(chatId, note);
}

export async function promptStep(chatId, stepId, draft) {
  const step = stepById(stepId);
  if (!step) return;

  const rows = [CANCEL_ROW];
  if (stepId === 'total') {
    const suggested = suggestedTotal(draft);
    if (suggested != null) {
      rows.unshift([{ text: `Use ${suggested} THB`, callback_data: 'v:sug' }]);
    }
  }

  const n = STEPS.findIndex((s) => s.id === stepId) + 1;
  let text = `${n}/${STEPS.length}. ${step.prompt}`;
  if (stepId === 'total') {
    const suggested = suggestedTotal(draft);
    if (suggested != null) {
      text += `\nSuggested (price × people): ${suggested} THB`;
    }
  }

  await reply(chatId, text, { reply_markup: buttons(rows) });
}

export async function handleAnswer(chatId, text) {
  const session = await loadSession(chatId);
  if (!session) {
    await sendMenu(chatId, 'No voucher in progress. Tap New voucher.');
    return;
  }

  if (session.step === 'preview') {
    await sendPreview(chatId, session.draft ?? {});
    return;
  }

  const parsed = parseStep(session.step, text);
  if (parsed.error) {
    await reply(chatId, parsed.error);
    await promptStep(chatId, session.step, session.draft ?? {});
    return;
  }

  const draft = { ...(session.draft ?? {}), [session.step]: parsed.value };
  const next = nextStepId(session.step);
  if (!next) {
    await saveSession(chatId, 'preview', draft);
    await sendPreview(chatId, draft);
    return;
  }

  await saveSession(chatId, next, draft);
  await promptStep(chatId, next, draft);
}

export async function useSuggestedTotal(chatId) {
  const session = await loadSession(chatId);
  if (!session || session.step !== 'total') {
    await reply(chatId, 'Total is not the current step.');
    return;
  }
  const suggested = suggestedTotal(session.draft ?? {});
  if (suggested == null) {
    await reply(chatId, 'Send the total in THB.');
    return;
  }
  await handleAnswer(chatId, suggested);
}

export async function sendPreview(chatId, draft) {
  await reply(chatId, formatTelegram(draft), {
    parse_mode: 'HTML',
    reply_markup: buttons([
      [{ text: 'Send report', callback_data: 'v:ok' }],
      [
        { text: 'Start over', callback_data: 'v:new' },
        { text: 'Cancel', callback_data: 'v:cancel' },
      ],
    ]),
  });
}

export async function confirmVoucher(chatId) {
  const session = await loadSession(chatId);
  if (!session || session.step !== 'preview') {
    await reply(chatId, 'Nothing to confirm. Tap New voucher.');
    return;
  }

  const d = session.draft ?? {};
  await db.insert(vouchers).values({
    chatId,
    voucherNo: d.voucherNo,
    tourName: d.tourName,
    touristName: d.touristName,
    hotelName: d.hotelName,
    serviceDate: d.serviceDate,
    people: d.people,
    price: d.price,
    total: d.total,
  }).run();

  await clearSession(chatId);

  await reply(chatId, formatTelegram(d), { parse_mode: 'HTML' });
  await sendHtmlDocument(chatId, htmlFilename(d.voucherNo), formatPrintHtml(d));
  await sendMenu(chatId, 'Voucher saved. Start another when you need it.');
}

export function helpText() {
  return [
    START_TEXT,
    '',
    'Fields each time: Voucher No., Tour Program, Customer, Hotel, Date service, Adults, Price, Total.',
    `Fixed on the form: ${COMPANY.legalName}, Confirm by ${COMPANY.confirmBy}, Contact No.${COMPANY.contactNo}, agency ${COMPANY.agencyName}.`,
    'Child / Infant stay blank (-), as on the sample voucher.',
    `Template: ${TEMPLATE_DOC}`,
  ].join('\n');
}
