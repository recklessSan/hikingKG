import {
  COMPANY,
  STEPS,
  TEMPLATE_DOC,
  type Draft,
  formatPrintHtml,
  formatTelegram,
  htmlFilename,
  nextStepId,
  parseStep,
  stepById,
  suggestedTotal,
} from "./voucher.js";
import type { InlineKeyboard, Outbound } from "./telegram.js";

export type KvStore = {
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
};

export type SessionState = { step: string; draft: Draft };

const START_TEXT =
  "Marlin Krabi tour voucher.\n\n" +
  "I fill the Tour Voucher the same way as the Google Doc template, then send the finished report here.\n" +
  "Google Docs is not written from this bot.\n\n" +
  "Commands: /new  /cancel  /help";

function sessionKey(chatId: number): string {
  return `tg:chat:${chatId}`;
}

function seenKey(updateId: number): string {
  return `tg:seen:${updateId}`;
}

function vouchersKey(chatId: number): string {
  return `tg:vouchers:${chatId}`;
}

function buttons(rows: InlineKeyboard["inline_keyboard"]): InlineKeyboard {
  return { inline_keyboard: rows };
}

const MENU = buttons([
  [{ text: "New voucher", callback_data: "v:new" }],
  [{ text: "Template (Google Doc)", url: TEMPLATE_DOC }],
]);

function asSession(value: unknown): SessionState | null {
  if (!value || typeof value !== "object") return null;
  const rec = value as { step?: unknown; draft?: unknown };
  if (typeof rec.step !== "string") return null;
  const draft = rec.draft && typeof rec.draft === "object" ? (rec.draft as Draft) : {};
  return { step: rec.step, draft };
}

async function loadSession(kv: KvStore, chatId: number): Promise<SessionState | null> {
  return asSession(await kv.get(sessionKey(chatId)));
}

async function saveSession(kv: KvStore, chatId: number, step: string, draft: Draft): Promise<void> {
  await kv.put(sessionKey(chatId), { step, draft });
}

async function clearSession(kv: KvStore, chatId: number): Promise<void> {
  await kv.delete(sessionKey(chatId));
}

function menu(chatId: number, text = START_TEXT): Outbound {
  return { type: "message", chatId, text, replyMarkup: MENU };
}

function promptOutbound(chatId: number, stepId: string, draft: Draft): Outbound | null {
  const step = stepById(stepId);
  if (!step) return null;
  const rows: InlineKeyboard["inline_keyboard"] = [[{ text: "Cancel", callback_data: "v:cancel" }]];
  const suggested = stepId === "total" ? suggestedTotal(draft) : null;
  if (suggested) {
    rows.unshift([{ text: `Use ${suggested} THB`, callback_data: "v:sug" }]);
  }
  const n = STEPS.findIndex((s) => s.id === stepId) + 1;
  let text = `${n}/${STEPS.length}. ${step.prompt}`;
  if (suggested) text += `\nSuggested (price × people): ${suggested} THB`;
  return { type: "message", chatId, text, replyMarkup: buttons(rows) };
}

function previewOutbound(chatId: number, draft: Draft): Outbound {
  return {
    type: "message",
    chatId,
    text: formatTelegram(draft),
    parseMode: "HTML",
    replyMarkup: buttons([
      [{ text: "Send report", callback_data: "v:ok" }],
      [
        { text: "Start over", callback_data: "v:new" },
        { text: "Cancel", callback_data: "v:cancel" },
      ],
    ]),
  };
}

async function startWizard(kv: KvStore, chatId: number): Promise<Outbound[]> {
  await saveSession(kv, chatId, STEPS[0].id, {});
  const prompt = promptOutbound(chatId, STEPS[0].id, {});
  return prompt ? [prompt] : [];
}

async function cancelWizard(kv: KvStore, chatId: number): Promise<Outbound[]> {
  await clearSession(kv, chatId);
  return [menu(chatId, "Cancelled. Nothing was saved.")];
}

async function handleAnswer(kv: KvStore, chatId: number, text: string): Promise<Outbound[]> {
  const session = await loadSession(kv, chatId);
  if (!session) return [menu(chatId, "No voucher in progress. Tap New voucher.")];
  if (session.step === "preview") return [previewOutbound(chatId, session.draft)];

  const parsed = parseStep(session.step, text);
  if ("error" in parsed) {
    const prompt = promptOutbound(chatId, session.step, session.draft);
    return prompt
      ? [{ type: "message", chatId, text: parsed.error }, prompt]
      : [{ type: "message", chatId, text: parsed.error }];
  }

  const draft: Draft = { ...session.draft, [session.step]: parsed.value };
  const next = nextStepId(session.step);
  if (!next) {
    await saveSession(kv, chatId, "preview", draft);
    return [previewOutbound(chatId, draft)];
  }
  await saveSession(kv, chatId, next, draft);
  const prompt = promptOutbound(chatId, next, draft);
  return prompt ? [prompt] : [];
}

async function confirmVoucher(kv: KvStore, chatId: number): Promise<Outbound[]> {
  const session = await loadSession(kv, chatId);
  if (!session || session.step !== "preview") {
    return [{ type: "message", chatId, text: "Nothing to confirm. Tap New voucher." }];
  }
  const d = session.draft;
  const existing = await kv.get(vouchersKey(chatId));
  const list = Array.isArray(existing) ? existing : [];
  list.push({ ...d, savedAt: Date.now() });
  await kv.put(vouchersKey(chatId), list);
  await clearSession(kv, chatId);
  return [
    { type: "message", chatId, text: formatTelegram(d), parseMode: "HTML" },
    {
      type: "document",
      chatId,
      filename: htmlFilename(d.voucherNo),
      html: formatPrintHtml(d),
      caption: "Tour voucher (HTML file — open or print)",
    },
    menu(chatId, "Voucher saved. Start another when you need it."),
  ];
}

function helpText(): string {
  return [
    START_TEXT,
    "",
    "Fields each time: Voucher No., Tour Program, Customer, Hotel, Date service, Adults, Price, Total.",
    `Fixed on the form: ${COMPANY.legalName}, Confirm by ${COMPANY.confirmBy}, Contact No.${COMPANY.contactNo}, agency ${COMPANY.agencyName}.`,
    "Child / Infant stay blank (-), as on the sample voucher.",
    `Template: ${TEMPLATE_DOC}`,
  ].join("\n");
}

function commandName(text: string): string | null {
  if (!text.startsWith("/")) return null;
  const token = text.split(/\s+/)[0] ?? "";
  return token.split("@")[0]?.toLowerCase() ?? null;
}

export async function handleMessage(kv: KvStore, chatId: number, text: string): Promise<Outbound[]> {
  const cmd = commandName(text);

  if (cmd === "/start") {
    const session = await loadSession(kv, chatId);
    if (session?.step === "preview") return [previewOutbound(chatId, session.draft)];
    if (session && stepById(session.step)) {
      const prompt = promptOutbound(chatId, session.step, session.draft);
      const notice: Outbound = {
        type: "message",
        chatId,
        text: "A voucher is already in progress. Send the next field, /cancel, or /new to restart.",
      };
      return prompt ? [notice, prompt] : [notice];
    }
    return [menu(chatId)];
  }

  if (cmd === "/help") return [{ type: "message", chatId, text: helpText() }];
  if (cmd === "/new") return startWizard(kv, chatId);
  if (cmd === "/cancel") return cancelWizard(kv, chatId);
  if (cmd) return [{ type: "message", chatId, text: "Unknown command. Use /new, /cancel, or /help." }];
  if (!text) return [{ type: "message", chatId, text: "Please send text for this field, or /cancel." }];
  return handleAnswer(kv, chatId, text);
}

export async function handleCallback(
  kv: KvStore,
  chatId: number,
  data: string,
  callbackQueryId: string,
): Promise<Outbound[]> {
  const ack: Outbound = { type: "answerCallback", callbackQueryId };
  if (data === "v:new") return [ack, ...(await startWizard(kv, chatId))];
  if (data === "v:cancel") return [ack, ...(await cancelWizard(kv, chatId))];
  if (data === "v:ok") return [ack, ...(await confirmVoucher(kv, chatId))];
  if (data === "v:sug") {
    const session = await loadSession(kv, chatId);
    if (!session || session.step !== "total") {
      return [ack, { type: "message", chatId, text: "Total is not the current step." }];
    }
    const suggested = suggestedTotal(session.draft);
    if (!suggested) return [ack, { type: "message", chatId, text: "Send the total in THB." }];
    return [ack, ...(await handleAnswer(kv, chatId, suggested))];
  }
  return [ack];
}

export async function markSeen(kv: KvStore, updateId: number): Promise<boolean> {
  const key = seenKey(updateId);
  if ((await kv.get(key)) != null) return false;
  await kv.put(key, { seenAt: Date.now() });
  return true;
}
