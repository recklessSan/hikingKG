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
import { handleCallback, handleMessage } from "../bot/lib/wizard.js";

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
  assert(start[0] && start[0].type === "message" && start[0].text.includes("Tour program"), "starts at tour pick-list");
  const afterTour = await handleCallback(mem, 1, "v:t:0", "cb1");
  assert(afterTour.some((a) => a.type === "message" && "text" in a && a.text.includes("Customer")), "customer after tour");
  const afterName = await handleMessage(mem, 1, "Anatolii");
  assert(afterName[0] && afterName[0].type === "message" && afterName[0].text.includes("Hotel"), "hotel next");
  await handleMessage(mem, 1, "Green Haven Villas Krabi");
  const afterDate = await handleCallback(mem, 1, "v:cd:2026-12-05", "cb2");
  assert(
    afterDate.some((a) => a.type === "message" && "text" in a && a.text.includes("Adult")),
    "categories after calendar",
  );
  const toggled = await handleCallback(mem, 1, "v:k:child", "cb-toggle", 42);
  assert(
    toggled.some((a) => a.type === "editMarkup" && a.messageId === 42),
    "category toggle edits the same keyboard",
  );
  assert(
    toggled.every((a) => a.type !== "message"),
    "category toggle does not send a new prompt",
  );
  const toggledOff = await handleCallback(mem, 1, "v:k:child", "cb-toggle-off", 42);
  assert(toggledOff.every((a) => a.type !== "message"), "second toggle still does not send a prompt");
  await handleCallback(mem, 1, "v:k:ok", "cb3");
  const afterCount = await handleMessage(mem, 1, "1");
  assert(afterCount.some((a) => a.type === "message" && "text" in a && a.text.toLowerCase().includes("price")), "typed count then price");
  await handleMessage(mem, 1, "1000");
  const done = await handleCallback(mem, 1, "v:sug", "cb5");
  const doc = done.find((a) => a.type === "document");
  assert(doc && doc.type === "document" && doc.filename.endsWith(".pdf"), "sends pdf with no preview");
  assert(done.every((a) => a.type !== "message" || !("text" in a && a.text.includes("Send report"))), "no preview confirm");
  console.log("selftest ok");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
