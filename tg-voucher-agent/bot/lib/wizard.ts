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
  type PaxId,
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

export type SessionState = { step: string; draft: Draft };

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

function countKeyboard(allowZero: boolean): InlineKeyboard {
  const nums = allowZero ? [0, 1, 2, 3, 4, 5, 6, 7, 8] : [1, 2, 3, 4, 5, 6, 7, 8];
  const row1 = nums.slice(0, 5).map((n) => ({ text: String(n), callback_data: `v:n:${n}` }));
  const row2 = nums.slice(5).map((n) => ({ text: String(n), callback_data: `v:n:${n}` }));
  return buttons([row1, row2, ...cancelRow()]);
}

function promptOutbound(chatId: number, stepId: string, draft: Draft): Outbound | null {
  if (stepId === "tourName") {
    return {
      type: "message",
      chatId,
      text: "Tour program — pick one:",
      replyMarkup: tourKeyboard(),
    };
  }
  if (stepId === "serviceDate") {
    const now = bangkokParts();
    const parsed = draft.calMonth ? parseMonthKey(draft.calMonth) : null;
    const year = parsed?.year ?? now.year;
    const month = parsed?.month ?? now.month;
    return {
      type: "message",
      chatId,
      text: "Date service — pick a day on the calendar:",
      replyMarkup: calendarKeyboard(year, month),
    };
  }
  if (stepId === "categories") {
    return {
      type: "message",
      chatId,
      text: "Who is on this voucher? Toggle Adult / Child / Infant (from the template), then tap Done.",
      replyMarkup: categoryKeyboard(draft),
    };
  }
  const countId = parsePaxCountStep(stepId);
  if (countId) {
    const meta = paxMeta(countId);
    return {
      type: "message",
      chatId,
      text: `${meta.plural} — how many? (or type a number)`,
      replyMarkup: countKeyboard(countId !== "adult"),
    };
  }
  const priceId = parsePaxPriceStep(stepId);
  if (priceId) {
    const meta = paxMeta(priceId);
    const count = draft[priceId]?.count ?? "";
    return {
      type: "message",
      chatId,
      text: `${meta.label} price per person, THB${count !== "" ? ` (${count} ${paxMeta(priceId).label.toLowerCase()}${Number(count) === 1 ? "" : "s"})` : ""}`,
      replyMarkup: buttons(cancelRow()),
    };
  }
  if (stepId === "touristName") {
    return {
      type: "message",
      chatId,
      text: "Customer — tourist name",
      replyMarkup: buttons(cancelRow()),
    };
  }
  if (stepId === "hotelName") {
    return {
      type: "message",
      chatId,
      text: "Hotel — hotel name",
      replyMarkup: buttons(cancelRow()),
    };
  }
  if (stepId === "total") {
    const suggested = suggestedTotal(draft);
    const rows: InlineKeyboard["inline_keyboard"] = [];
    if (suggested) rows.push([{ text: `Use ${suggested} THB`, callback_data: "v:sug" }]);
    rows.push(...cancelRow());
    let text = "Total cost, THB";
    if (suggested) text += `\nSuggested (sum of each category): ${suggested} THB`;
    return { type: "message", chatId, text, replyMarkup: buttons(rows) };
  }
  return null;
}

async function startWizard(kv: KvStore, chatId: number): Promise<Outbound[]> {
  const now = bangkokParts();
  const draft: Draft = { categories: ["adult"], calMonth: monthKey(now.year, now.month) };
  await saveSession(kv, chatId, "tourName", draft);
  const prompt = promptOutbound(chatId, "tourName", draft);
  return prompt ? [prompt] : [];
}

async function cancelWizard(kv: KvStore, chatId: number): Promise<Outbound[]> {
  await clearSession(kv, chatId);
  return [menu(chatId, "Cancelled. Nothing was saved.")];
}

async function finishVoucher(kv: KvStore, chatId: number, draftIn: Draft): Promise<Outbound[]> {
  const voucherNo = await nextVoucherNo(kv);
  const draft: Draft = { ...draftIn, voucherNo };
  const existing = await kv.get(vouchersKey(chatId));
  const list = Array.isArray(existing) ? existing : [];
  list.push({ ...draft, savedAt: Date.now() });
  await kv.put(vouchersKey(chatId), list);
  await clearSession(kv, chatId);
  const bytes = await renderVoucherPdf(draft);
  return [
    {
      type: "document",
      chatId,
      filename: pdfFilename(voucherNo),
      bytes,
      mimeType: "application/pdf",
      caption: `Tour voucher ${voucherNo}`,
    },
    menu(chatId, "Voucher sent. Start another when you need it."),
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
          { type: "message", chatId, text: "Pick at least one of Adult, Child, or Infant." },
          promptOutbound(chatId, "categories", draft)!,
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
  if (!next) return finishVoucher(kv, chatId, draft);
  await saveSession(kv, chatId, next, draft);
  const prompt = promptOutbound(chatId, next, draft);
  return prompt ? [prompt] : [];
}

async function handleAnswer(kv: KvStore, chatId: number, text: string): Promise<Outbound[]> {
  const session = await loadSession(kv, chatId);
  if (!session) return [menu(chatId, "No voucher in progress. Tap New voucher.")];
  if (session.step === "tourName") {
    return [{ type: "message", chatId, text: "Pick a tour from the buttons." }, promptOutbound(chatId, "tourName", session.draft)!];
  }
  if (session.step === "serviceDate") {
    return [
      { type: "message", chatId, text: "Pick the date from the calendar." },
      promptOutbound(chatId, "serviceDate", session.draft)!,
    ];
  }
  if (session.step === "categories") {
    return [
      { type: "message", chatId, text: "Toggle categories on the buttons, then tap Done." },
      promptOutbound(chatId, "categories", session.draft)!,
    ];
  }

  const parsed = parseStep(session.step, text);
  if ("error" in parsed) {
    const prompt = promptOutbound(chatId, session.step, session.draft);
    return prompt
      ? [{ type: "message", chatId, text: parsed.error }, prompt]
      : [{ type: "message", chatId, text: parsed.error }];
  }
  return applyValue(kv, chatId, session, parsed.value);
}

function helpText(): string {
  return [
    START_TEXT,
    "",
    "Tour program is a button list. Date is a calendar. Voucher No. is assigned automatically.",
    "Passenger lines on the form: Adult, Child, Infant — counts and prices only for the categories you select.",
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
      const prompt = promptOutbound(chatId, session.step, session.draft);
      const notice: Outbound = {
        type: "message",
        chatId,
        text: "A voucher is already in progress. Continue, /cancel, or /new to restart.",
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
  if (data === "v:noop") return [ack];
  if (data === "v:new") return [ack, ...(await startWizard(kv, chatId))];
  if (data === "v:cancel") return [ack, ...(await cancelWizard(kv, chatId))];

  const session = await loadSession(kv, chatId);

  if (data === "v:sug") {
    if (!session || session.step !== "total") {
      return [ack, { type: "message", chatId, text: "Total is not the current step." }];
    }
    const suggested = suggestedTotal(session.draft);
    if (!suggested) return [ack, { type: "message", chatId, text: "Send the total in THB." }];
    return [ack, ...(await applyValue(kv, chatId, session, suggested))];
  }

  if (data.startsWith("v:t:")) {
    if (!session || session.step !== "tourName") {
      return [ack, { type: "message", chatId, text: "Tour is not the current step." }];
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
    return [ack, promptOutbound(chatId, "serviceDate", draft)!];
  }

  if (data.startsWith("v:cd:")) {
    if (!session || session.step !== "serviceDate") {
      return [ack, { type: "message", chatId, text: "Date is not the current step." }];
    }
    const raw = data.slice(5);
    const picked = raw === "today" ? bangkokParts() : parseDayKey(raw);
    if (!picked) return [ack];
    const value = formatVoucherDate(picked.year, picked.month, picked.day);
    return [ack, ...(await applyValue(kv, chatId, session, value))];
  }

  if (data.startsWith("v:k:")) {
    if (!session || session.step !== "categories") {
      return [ack, { type: "message", chatId, text: "Passenger categories are not the current step." }];
    }
    const which = data.slice(4);
    if (which === "ok") {
      if (selectedCategories(session.draft).length === 0) {
        return [ack, { type: "message", chatId, text: "Pick at least one category." }, promptOutbound(chatId, "categories", session.draft)!];
      }
      const next = nextStepId("categories", session.draft);
      if (!next) return [ack, ...(await finishVoucher(kv, chatId, session.draft))];
      await saveSession(kv, chatId, next, session.draft);
      return [ack, promptOutbound(chatId, next, session.draft)!];
    }
    if (which === "adult" || which === "child" || which === "infant") {
      const draft = { ...session.draft, categories: toggleCategory(session.draft, which) };
      await saveSession(kv, chatId, "categories", draft);
      return [ack, promptOutbound(chatId, "categories", draft)!];
    }
    return [ack];
  }

  if (data.startsWith("v:n:")) {
    if (!session || !parsePaxCountStep(session.step)) {
      return [ack, { type: "message", chatId, text: "Count is not the current step." }];
    }
    return [ack, ...(await applyValue(kv, chatId, session, Number(data.slice(4))))];
  }

  return [ack];
}

export async function markSeen(kv: KvStore, updateId: number): Promise<boolean> {
  const key = seenKey(updateId);
  if ((await kv.get(key)) != null) return false;
  await kv.put(key, { seenAt: Date.now() });
  return true;
}
