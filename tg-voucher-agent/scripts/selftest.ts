import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { calendarKeyboard, formatVoucherDate } from "../bot/lib/calendar.js";
import { formatVoucherNo, nextVoucherNo, yearPrefix } from "../bot/lib/counter.js";
import { renderVoucherPdf } from "../bot/lib/pdf.js";
import { TOUR_PROGRAMS } from "../bot/lib/tours.js";
import { createFileKv } from "../bot/lib/file-kv.js";
import {
  formatPaxLine,
  nextStepId,
  selectedCategories,
  suggestedTotal,
  type Draft,
} from "../bot/lib/voucher.js";
import { filledSummary, handleCallback, handleMessage } from "../bot/lib/wizard.js";

function assert(cond: unknown, msg: string): void {
  if (!cond) throw new Error(msg);
}

async function main(): Promise<void> {
  assert(TOUR_PROGRAMS[0] === "Hong Islands", "template sample tour first");
  assert(TOUR_PROGRAMS.length >= 2, "tour pick-list has more than the sample");

  const draft: Draft = {
    categories: ["adult", "child"],
    adult: { count: 1, price: "1000" },
    child: { count: 2, price: "500" },
    infant: { count: 0 },
    total: "2000",
  };
  assert(suggestedTotal(draft) === "2000", `suggested ${suggestedTotal(draft)}`);
  assert(formatPaxLine("adult", draft).includes("1000 X 1"), formatPaxLine("adult", draft));
  assert(formatPaxLine("infant", draft).startsWith("Infant:-"), formatPaxLine("infant", draft));
  assert(nextStepId("categories", draft) === "adultCount", "pax steps follow selection");
  assert(selectedCategories({ categories: [] }).length === 0, "empty selection stays empty");

  const kb = calendarKeyboard(2026, 12);
  assert(kb.inline_keyboard.length > 4, "calendar has weeks");
  assert(formatVoucherDate(2026, 12, 5) === "5/12/2026", "template date format");

  const dir = mkdtempSync(join(tmpdir(), "voucher-selftest-"));
  process.env.STATE_PATH = join(dir, "kv.json");
  process.env.COUNTER_PATH = join(dir, "vouchers.sqlite");
  const kv = createFileKv(join(dir, "kv.json"));
  const sqlite = join(dir, "vouchers.sqlite");
  const a = await nextVoucherNo(kv, sqlite);
  const b = await nextVoucherNo(kv, sqlite);
  const prefix = yearPrefix();
  assert(a === formatVoucherNo(prefix, 1), a);
  assert(b === formatVoucherNo(prefix, 2), b);

  const pdf = await renderVoucherPdf({
    voucherNo: "15/732",
    tourName: "Hong Islands",
    touristName: "Anatolii",
    hotelName: "Green Haven Villas Krabi",
    serviceDate: "5/12/2026",
    categories: ["adult"],
    adult: { count: 1, price: "1000" },
    total: "1000",
  });
  assert(pdf.subarray(0, 4).toString() === "%PDF", "pdf magic");
  const sample = join(dir, "sample.pdf");
  writeFileSync(sample, pdf);
  console.log("wrote", sample, "bytes", pdf.length);

  const mem = createFileKv(join(dir, "wizard.json"));
  const start = await handleMessage(mem, 1, "/new");
  assert(start[0] && start[0].type === "prompt" && start[0].text.includes("Tour program"), "starts at tour pick-list");
  assert(start[0].type === "prompt" && start[0].messageId == null, "first prompt is a new message");
  const afterTour = await handleCallback(mem, 1, "v:t:0", "cb1", 42);
  const tourPrompt = afterTour.find((a) => a.type === "prompt");
  assert(tourPrompt && tourPrompt.type === "prompt" && tourPrompt.messageId === 42, "edits same wizard message after tour");
  assert(tourPrompt.type === "prompt" && tourPrompt.text.includes("Customer") && tourPrompt.text.includes("Hong Islands"), "heading + summary");
  const afterName = await handleMessage(mem, 1, "Anatolii");
  assert(afterName[0] && afterName[0].type === "prompt" && afterName[0].messageId === 42, "typed name edits same message");
  assert(afterName[0].type === "prompt" && afterName[0].text.includes("Hotel") && afterName[0].text.includes("Anatolii"));
  await handleMessage(mem, 1, "Green Haven Villas Krabi");
  const afterDate = await handleCallback(mem, 1, "v:cd:2026-12-05", "cb2", 42);
  const datePrompt = afterDate.find((a) => a.type === "prompt");
  assert(datePrompt && datePrompt.type === "prompt" && datePrompt.messageId === 42 && datePrompt.text.includes("Who is travelling"));
  const toggled = await handleCallback(mem, 1, "v:k:child", "cb-toggle", 42);
  const togglePrompt = toggled.find((a) => a.type === "prompt");
  assert(togglePrompt && togglePrompt.type === "prompt" && togglePrompt.messageId === 42, "category toggle edits same message");
  assert(toggled.every((a) => a.type !== "message"), "no extra chat message on toggle");
  assert(togglePrompt.type === "prompt" && togglePrompt.text.includes("Child"));
  const toggledOff = await handleCallback(mem, 1, "v:k:child", "cb-toggle-off", 42);
  assert(toggledOff.every((a) => a.type !== "message"));
  await handleCallback(mem, 1, "v:k:ok", "cb3", 42);
  const afterCount = await handleMessage(mem, 1, "1");
  assert(afterCount[0] && afterCount[0].type === "prompt" && afterCount[0].messageId === 42 && afterCount[0].text.toLowerCase().includes("price"));
  await handleMessage(mem, 1, "1000");
  const done = await handleCallback(mem, 1, "v:sug", "cb5", 42);
  const doc = done.find((a) => a.type === "document");
  const donePrompt = done.find((a) => a.type === "prompt");
  assert(doc && doc.type === "document" && doc.filename.endsWith(".pdf"), "sends pdf with no preview");
  assert(donePrompt && donePrompt.type === "prompt" && donePrompt.messageId === 42, "wizard message becomes done/menu");
  assert(done.every((a) => a.type !== "message"));
  assert(filledSummary({ tourName: "Hong Islands", touristName: "Anatolii" }).join(" ").includes("Hong Islands"));
  console.log("selftest ok");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
