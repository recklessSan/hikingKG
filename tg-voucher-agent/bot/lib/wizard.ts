import {
  bangkokParts,
  calendarKeyboard,
  formatVoucherDate,
  monthKey,
  parseDayKey,
  parseMonthKey,
} from "./calendar.js";
import { nextVoucherNo } from "./counter.js";
import { renderVoucherPdf } from "./pdf.js";
import { TOUR_PROGRAMS, tourByIndex } from "./tours.js";
import type { InlineKeyboard, Outbound } from "./telegram.js";
import {
  COMPANY,
  PAX,
  TEMPLATE_DOC,
  type Draft,
  nextStepId,
  parsePaxCountStep,
  parsePaxPriceStep,
  parseStep,
  paxMeta,
  pdfFilename,
  selectedCategories,
  suggestedTotal,
  toggleCategory,
} from "./voucher.js";

export type KvStore = {
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
};

export type SessionState = { step: string; draft: Draft; promptMessageId?: number };

const START_TEXT =
  "Marlin Krabi tour voucher.\n\n" +
  "Pick the tour, fill the guest, then I send the PDF (same layout as the Google Doc template).\n" +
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

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function asSession(value: unknown): SessionState | null {
  if (!value || typeof value !== "object") return null;
  const rec = value as { step?: unknown; draft?: unknown; promptMessageId?: unknown };
  if (typeof rec.step !== "string") return null;
  const draft = rec.draft && typeof rec.draft === "object" ? (rec.draft as Draft) : {};
  const promptMessageId = typeof rec.promptMessageId === "number" ? rec.promptMessageId : undefined;
  return { step: rec.step, draft, promptMessageId };
}

async function loadSession(kv: KvStore, chatId: number): Promise<SessionState | null> {
  return asSession(await kv.get(sessionKey(chatId)));
}

async function saveSession(
  kv: KvStore,
  chatId: number,
  step: string,
  draft: Draft,
  promptMessageId?: number,
): Promise<void> {
  const prev = await loadSession(kv, chatId);
  await kv.put(sessionKey(chatId), {
    step,
    draft,
    promptMessageId: promptMessageId ?? prev?.promptMessageId,
  });
}

export async function rememberPromptMessage(kv: KvStore, chatId: number, messageId: number): Promise<void> {
  const session = await loadSession(kv, chatId);
  if (!session) return;
  await kv.put(sessionKey(chatId), { ...session, promptMessageId: messageId });
}

async function clearSession(kv: KvStore, chatId: number): Promise<void> {
  await kv.delete(sessionKey(chatId));
}

function cancelRow(): InlineKeyboard["inline_keyboard"] {
  return [[{ text: "Cancel", callback_data: "v:cancel" }]];
}

function tourKeyboard(): InlineKeyboard {
  const rows = TOUR_PROGRAMS.map((name, i) => [{ text: name, callback_data: `v:t:${i}` }]);
  rows.push([{ text: "Cancel", callback_data: "v:cancel" }]);
  return buttons(rows);
}

function categoryKeyboard(draft: Draft): InlineKeyboard {
  const selected = new Set(selectedCategories(draft));
  const row = PAX.map((p) => ({
    text: selected.has(p.id) ? `✓ ${p.label}` : p.label,
    callback_data: `v:k:${p.id}`,
  }));
  return buttons([row, [{ text: "Done", callback_data: "v:k:ok" }], ...cancelRow()]);
}

export function filledSummary(draft: Draft): string[] {
  const lines: string[] = [];
  if (draft.tourName) lines.push(`Tour: ${draft.tourName}`);
  if (draft.touristName) lines.push(`Customer: ${draft.touristName}`);
  if (draft.hotelName) lines.push(`Hotel: ${draft.hotelName}`);
  if (draft.serviceDate) lines.push(`Date service: ${draft.serviceDate}`);
  const cats = selectedCategories(draft);
  if (cats.length) lines.push(`Categories: ${cats.map((id) => paxMeta(id).label).join(", ")}`);
  for (const id of cats) {
    const line = draft[id];
    if (line?.count && line.count > 0) {
      const price = line.price ? ` × ${line.price} THB` : "";
      lines.push(`${paxMeta(id).label}: ${line.count}${price}`);
    }
  }
  if (draft.total) lines.push(`Total: ${draft.total} THB`);
  return lines;
}

function stepCopy(stepId: string, draft: Draft): { heading: string; hint?: string; replyMarkup: InlineKeyboard } {
  if (stepId === "tourName") {
    return { heading: "Tour program — pick one", replyMarkup: tourKeyboard() };
  }
  if (stepId === "touristName") {
    return { heading: "Customer — tourist name", replyMarkup: buttons(cancelRow()) };
  }
  if (stepId === "hotelName") {
    return { heading: "Hotel — hotel name", replyMarkup: buttons(cancelRow()) };
  }
  if (stepId === "serviceDate") {
    const now = bangkokParts();
    const parsed = draft.calMonth ? parseMonthKey(draft.calMonth) : null;
    return {
      heading: "Date service — pick a day",
      replyMarkup: calendarKeyboard(parsed?.year ?? now.year, parsed?.month ?? now.month),
    };
  }
  if (stepId === "categories") {
    return {
      heading: "Who is travelling?",
      hint: "Toggle Adult / Child / Infant, then Done.",
      replyMarkup: categoryKeyboard(draft),
    };
  }
  const countId = parsePaxCountStep(stepId);
  if (countId) {
    const meta = paxMeta(countId);
    return {
      heading: `${meta.plural} — how many?`,
      hint: countId === "adult" ? "Type a whole number, e.g. 1 or 2." : "Type a whole number (0 to skip).",
      replyMarkup: buttons(cancelRow()),
    };
  }
  const priceId = parsePaxPriceStep(stepId);
  if (priceId) {
    const meta = paxMeta(priceId);
    const count = draft[priceId]?.count;
    return {
      heading: `${meta.label} price per person, THB`,
      hint: count != null ? `For ${count} ${meta.label.toLowerCase()}${count === 1 ? "" : "s"}.` : undefined,
      replyMarkup: buttons(cancelRow()),
    };
  }
  if (stepId === "total") {
    const suggested = suggestedTotal(draft);
    const rows: InlineKeyboard["inline_keyboard"] = [];
    if (suggested) rows.push([{ text: `Use ${suggested} THB`, callback_data: "v:sug" }]);
    rows.push(...cancelRow());
    return {
      heading: "Total cost, THB",
      hint: suggested ? `Suggested (sum of each category): ${suggested} THB` : undefined,
      replyMarkup: buttons(rows),
    };
  }
  return { heading: "Continue", replyMarkup: buttons(cancelRow()) };
}

function wizardText(stepId: string, draft: Draft, error?: string): string {
  const copy = stepCopy(stepId, draft);
  const parts = [`<b>${escapeHtml(copy.heading)}</b>`];
  if (error) parts.push(escapeHtml(error));
  else if (copy.hint) parts.push(escapeHtml(copy.hint));
  const summary = filledSummary(draft);
  if (summary.length) {
    parts.push("");
    parts.push(...summary.map(escapeHtml));
  }
  return parts.join("\n");
}

function promptOutbound(
  chatId: number,
  stepId: string,
  draft: Draft,
  promptMessageId?: number,
  error?: string,
): Outbound {
  const copy = stepCopy(stepId, draft);
  return {
    type: "prompt",
    chatId,
    text: wizardText(stepId, draft, error),
    parseMode: "HTML",
    replyMarkup: copy.replyMarkup,
    messageId: promptMessageId,
  };
}

function screen(
  chatId: number,
  text: string,
  replyMarkup: InlineKeyboard,
  promptMessageId?: number,
): Outbound {
  return {
    type: "prompt",
    chatId,
    text,
    replyMarkup,
    messageId: promptMessageId,
  };
}

async function startWizard(kv: KvStore, chatId: number, promptMessageId?: number): Promise<Outbound[]> {
  const now = bangkokParts();
  const draft: Draft = { categories: ["adult"], calMonth: monthKey(now.year, now.month) };
  await saveSession(kv, chatId, "tourName", draft, promptMessageId);
  return [promptOutbound(chatId, "tourName", draft, promptMessageId)];
}

async function cancelWizard(kv: KvStore, chatId: number, promptMessageId?: number): Promise<Outbound[]> {
  const session = await loadSession(kv, chatId);
  const messageId = promptMessageId ?? session?.promptMessageId;
  await clearSession(kv, chatId);
  return [screen(chatId, "Cancelled. Nothing was saved.", MENU, messageId)];
}

async function finishVoucher(
  kv: KvStore,
  chatId: number,
  draftIn: Draft,
  promptMessageId?: number,
): Promise<Outbound[]> {
  const voucherNo = await nextVoucherNo(kv);
  const draft: Draft = { ...draftIn, voucherNo };
  const existing = await kv.get(vouchersKey(chatId));
  const list = Array.isArray(existing) ? existing : [];
  list.push({ ...draft, savedAt: Date.now() });
  await kv.put(vouchersKey(chatId), list);
  const session = await loadSession(kv, chatId);
  const messageId = promptMessageId ?? session?.promptMessageId;
  await clearSession(kv, chatId);
  const bytes = await renderVoucherPdf(draft);
  return [
    screen(chatId, `Voucher ${voucherNo} sent. Start another when you need it.`, MENU, messageId),
    {
      type: "document",
      chatId,
      filename: pdfFilename(voucherNo),
      bytes,
      mimeType: "application/pdf",
      caption: `Tour voucher ${voucherNo}`,
    },
  ];
}

async function applyValue(
  kv: KvStore,
  chatId: number,
  session: SessionState,
  value: string | number,
): Promise<Outbound[]> {
  let draft: Draft = { ...session.draft };
  const countId = parsePaxCountStep(session.step);
  const priceId = parsePaxPriceStep(session.step);
  if (countId) {
    const count = Number(value);
    if (count === 0) {
      draft = {
        ...draft,
        categories: selectedCategories(draft).filter((id) => id !== countId),
        [countId]: {},
      };
      if (selectedCategories(draft).length === 0) {
        draft.categories = ["adult"];
        await saveSession(kv, chatId, "categories", draft);
        return [
          promptOutbound(
            chatId,
            "categories",
            draft,
            session.promptMessageId,
            "Pick at least one of Adult, Child, or Infant.",
          ),
        ];
      }
    } else {
      draft = { ...draft, [countId]: { ...draft[countId], count } };
    }
  } else if (priceId) {
    draft = { ...draft, [priceId]: { ...draft[priceId], price: String(value) } };
  } else if (session.step === "total") {
    draft = { ...draft, total: String(value) };
  } else {
    draft = { ...draft, [session.step]: value };
  }

  const next = session.step === "total" ? null : nextStepId(session.step, draft);
  if (!next) return finishVoucher(kv, chatId, draft, session.promptMessageId);
  await saveSession(kv, chatId, next, draft);
  return [promptOutbound(chatId, next, draft, session.promptMessageId)];
}

async function handleAnswer(kv: KvStore, chatId: number, text: string): Promise<Outbound[]> {
  const session = await loadSession(kv, chatId);
  if (!session) return [screen(chatId, "No voucher in progress. Tap New voucher.", MENU)];
  if (session.step === "tourName") {
    return [
      promptOutbound(chatId, "tourName", session.draft, session.promptMessageId, "Pick a tour from the buttons."),
    ];
  }
  if (session.step === "serviceDate") {
    return [
      promptOutbound(chatId, "serviceDate", session.draft, session.promptMessageId, "Pick the date from the calendar."),
    ];
  }
  if (session.step === "categories") {
    return [
      promptOutbound(
        chatId,
        "categories",
        session.draft,
        session.promptMessageId,
        "Toggle categories on the buttons, then tap Done.",
      ),
    ];
  }

  const parsed = parseStep(session.step, text);
  if ("error" in parsed) {
    return [promptOutbound(chatId, session.step, session.draft, session.promptMessageId, parsed.error)];
  }
  return applyValue(kv, chatId, session, parsed.value);
}

function helpText(): string {
  return [
    START_TEXT,
    "",
    "Tour program is a button list. Date is a calendar. Voucher No. is assigned automatically.",
    "Passenger lines: Adult, Child, Infant — tap checkmarks in place, then type each count and price.",
    "The bot keeps one wizard message and edits it as you go.",
    `Fixed on the form: ${COMPANY.legalName}, Confirm by ${COMPANY.confirmBy}, Contact No.${COMPANY.contactNo}, agency ${COMPANY.agencyName}.`,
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
    if (session) {
      return [promptOutbound(chatId, session.step, session.draft, session.promptMessageId)];
    }
    return [screen(chatId, START_TEXT, MENU)];
  }

  if (cmd === "/help") return [{ type: "message", chatId, text: helpText() }];
  if (cmd === "/new") return startWizard(kv, chatId);
  if (cmd === "/cancel") return cancelWizard(kv, chatId);
  if (cmd) return [{ type: "message", chatId, text: "Unknown command. Use /new, /cancel, or /help." }];
  if (!text) {
    const session = await loadSession(kv, chatId);
    if (session) {
      return [promptOutbound(chatId, session.step, session.draft, session.promptMessageId, "Please send a value, or /cancel.")];
    }
    return [screen(chatId, "Please send text, or /cancel.", MENU)];
  }
  return handleAnswer(kv, chatId, text);
}

function ackCallback(callbackQueryId: string, text?: string): Outbound {
  return text
    ? { type: "answerCallback", callbackQueryId, text }
    : { type: "answerCallback", callbackQueryId };
}

export async function handleCallback(
  kv: KvStore,
  chatId: number,
  data: string,
  callbackQueryId: string,
  messageId?: number,
): Promise<Outbound[]> {
  const ack = ackCallback(callbackQueryId);
  if (data === "v:noop") return [ack];
  if (data === "v:new") return [ack, ...(await startWizard(kv, chatId, messageId))];
  if (data === "v:cancel") return [ack, ...(await cancelWizard(kv, chatId, messageId))];

  const session = await loadSession(kv, chatId);
  if (session && messageId != null && session.promptMessageId !== messageId) {
    await saveSession(kv, chatId, session.step, session.draft, messageId);
    session.promptMessageId = messageId;
  }

  if (data === "v:sug") {
    if (!session || session.step !== "total") {
      return [ackCallback(callbackQueryId, "Total is not the current step.")];
    }
    const suggested = suggestedTotal(session.draft);
    if (!suggested) return [ackCallback(callbackQueryId, "Send the total in THB.")];
    return [ack, ...(await applyValue(kv, chatId, session, suggested))];
  }

  if (data.startsWith("v:t:")) {
    if (!session || session.step !== "tourName") {
      return [ackCallback(callbackQueryId, "Tour is not the current step.")];
    }
    const name = tourByIndex(Number(data.slice(4)));
    if (!name) return [ack];
    return [ack, ...(await applyValue(kv, chatId, session, name))];
  }

  if (data.startsWith("v:cm:")) {
    if (!session || session.step !== "serviceDate") return [ack];
    const parsed = parseMonthKey(data.slice(5));
    if (!parsed) return [ack];
    const draft = { ...session.draft, calMonth: monthKey(parsed.year, parsed.month) };
    await saveSession(kv, chatId, "serviceDate", draft);
    return [ack, promptOutbound(chatId, "serviceDate", draft, session.promptMessageId ?? messageId)];
  }

  if (data.startsWith("v:cd:")) {
    if (!session || session.step !== "serviceDate") {
      return [ackCallback(callbackQueryId, "Date is not the current step.")];
    }
    const raw = data.slice(5);
    const picked = raw === "today" ? bangkokParts() : parseDayKey(raw);
    if (!picked) return [ack];
    const value = formatVoucherDate(picked.year, picked.month, picked.day);
    return [ack, ...(await applyValue(kv, chatId, session, value))];
  }

  if (data.startsWith("v:k:")) {
    if (!session || session.step !== "categories") {
      return [ackCallback(callbackQueryId, "Passenger categories are not the current step.")];
    }
    const which = data.slice(4);
    if (which === "ok") {
      if (selectedCategories(session.draft).length === 0) {
        return [ackCallback(callbackQueryId, "Pick at least one of Adult, Child, or Infant.")];
      }
      const next = nextStepId("categories", session.draft);
      if (!next) return [ack, ...(await finishVoucher(kv, chatId, session.draft, session.promptMessageId))];
      await saveSession(kv, chatId, next, session.draft);
      return [ack, promptOutbound(chatId, next, session.draft, session.promptMessageId ?? messageId)];
    }
    if (which === "adult" || which === "child" || which === "infant") {
      const draft = { ...session.draft, categories: toggleCategory(session.draft, which) };
      await saveSession(kv, chatId, "categories", draft);
      return [ack, promptOutbound(chatId, "categories", draft, session.promptMessageId ?? messageId)];
    }
    return [ack];
  }

  return [ack];
}

export async function markSeen(kv: KvStore, updateId: number): Promise<boolean> {
  const key = seenKey(updateId);
  if ((await kv.get(key)) != null) return false;
  await kv.put(key, { seenAt: Date.now() });
  return true;
}
