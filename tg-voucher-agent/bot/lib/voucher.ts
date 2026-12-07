// Labels from the public Google Doc template (export, no login):
// https://docs.google.com/document/d/1t3yadVEKut9uLg2qA0peua0D94dz6nDopzGOY74VQCs/export?format=txt

export const TEMPLATE_DOC =
  "https://docs.google.com/document/d/1t3yadVEKut9uLg2qA0peua0D94dz6nDopzGOY74VQCs/edit";

export const COMPANY = {
  address: "119 Moo 3, Nhong Thalay, Muang Krabi 81180 Thailand",
  phones: "+66-87-891-9969, +66-64-44801873",
  email: "Chananikarn65601@gmail.co",
  legalName: "MARLIN KRABI CO.LTD",
  title: "Tour Voucher",
  confirmBy: "Maew/Mariia",
  contactNo: "+66878919969",
  agencyName: "Marlin Krabi CO.LTD (FAT CAT TOUR)",
};

export type Draft = {
  voucherNo?: string;
  tourName?: string;
  touristName?: string;
  hotelName?: string;
  serviceDate?: string;
  people?: number;
  price?: string;
  total?: string;
};

export const STEPS = [
  { id: "voucherNo", prompt: "Voucher No. — as on the form, e.g. 15/732" },
  { id: "tourName", prompt: "Tour Program — tour name, e.g. Hong Islands" },
  { id: "touristName", prompt: "Customer — tourist name" },
  { id: "hotelName", prompt: "Hotel — hotel name" },
  { id: "serviceDate", prompt: "Date service — as on the voucher, e.g. 5/12/2026" },
  { id: "people", prompt: "Adults — number of people (integer)" },
  { id: "price", prompt: "Price per person, THB (bottom line: Price)" },
  { id: "total", prompt: "Total cost, THB (or tap the suggested amount)" },
] as const;

export type StepId = (typeof STEPS)[number]["id"];

export function stepById(id: string) {
  return STEPS.find((s) => s.id === id) ?? null;
}

export function nextStepId(id: string): StepId | null {
  const i = STEPS.findIndex((s) => s.id === id);
  if (i < 0 || i + 1 >= STEPS.length) return null;
  return STEPS[i + 1].id;
}

export function formatAmount(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

export function parsePeople(text: string): { value: number } | { error: string } {
  const n = Number(String(text).trim().replace(/[^\d.-]/g, ""));
  if (!Number.isInteger(n) || n < 1 || n > 999) {
    return { error: "Send a whole number of people, e.g. 1 or 2." };
  }
  return { value: n };
}

export function parseAmount(text: string): { value: string } | { error: string } {
  const cleaned = String(text).replace(/THB/gi, "").replace(/[,\s]/g, "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return { error: "Send an amount in THB, e.g. 1000." };
  }
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n < 0) {
    return { error: "Send an amount in THB, e.g. 1000." };
  }
  return { value: formatAmount(n) };
}

export function suggestedTotal(draft: Draft): string | null {
  const people = Number(draft.people);
  const price = Number(String(draft.price ?? "").replace(/,/g, ""));
  if (!Number.isFinite(people) || !Number.isFinite(price)) return null;
  return formatAmount(people * price);
}

export function parseStep(stepId: string, text: string): { value: string | number } | { error: string } {
  const raw = String(text ?? "").trim();
  if (!raw) return { error: "Please send a value, or /cancel." };
  if (stepId === "people") return parsePeople(raw);
  if (stepId === "price" || stepId === "total") return parseAmount(raw);
  if (raw.length > 200) return { error: "That is too long (max 200 characters)." };
  return { value: raw };
}

export function personLabel(n: number | string | undefined): string {
  return Number(n) === 1 ? "Person" : "Persons";
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function formatTelegram(draft: Draft): string {
  const c = COMPANY;
  const people = draft.people;
  const price = draft.price;
  const e = escapeHtml;
  return [
    e(c.address),
    `${e(c.phones)} ${e(c.email)}`,
    `<b>${e(c.legalName)}</b>`,
    `<b>${e(c.title)}</b>`,
    "",
    `<b>Voucher No.</b>${e(draft.voucherNo)}    Booking Detail`,
    `<b>Tour Program:</b> ${e(draft.tourName)}    <b>Date service:</b> ${e(draft.serviceDate)}    <b>Customer:</b> ${e(draft.touristName)}    <b>Confirm by:</b> ${e(c.confirmBy)}`,
    `<b>Hotel:</b> ${e(draft.hotelName)}    Contact No.${e(c.contactNo)}`,
    `<b>Agency name:</b> ${e(c.agencyName)}`,
    "",
    `Adult: ${e(people)} ${personLabel(people)} / Price: ${e(price)} X ${e(people)} THB`,
    "Child:- Person / Price:- THB",
    "Infant:- Person / Price:- THB",
    `<b>Total: ${e(draft.total)} THB</b>`,
  ].join("\n");
}

export function formatPrintHtml(draft: Draft): string {
  const c = COMPANY;
  const e = escapeHtml;
  const people = draft.people;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Tour Voucher ${e(draft.voucherNo)}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; color: #111; max-width: 720px; margin: 24px auto; padding: 0 16px; }
    .head { text-align: center; line-height: 1.4; }
    .company { font-weight: 700; letter-spacing: 0.04em; margin: 8px 0 0; }
    .title { font-size: 1.35em; font-weight: 700; margin: 12px 0 16px; }
    table { width: 100%; border-collapse: collapse; }
    td { vertical-align: top; padding: 6px 8px; }
    .box td { border: 1px solid #333; }
    .prices { margin-top: 28px; }
    .prices td { padding: 4px 0; }
    .total { font-weight: 700; margin-top: 8px; }
  </style>
</head>
<body>
  <div class="head">
    <div>${e(c.address)}</div>
    <div>${e(c.phones)} ${e(c.email)}</div>
    <div class="company">${e(c.legalName)}</div>
    <div class="title">${e(c.title)}</div>
  </div>
  <table class="box">
    <tr>
      <td><b>Voucher No.</b>${e(draft.voucherNo)}</td>
      <td>Booking Detail</td>
    </tr>
    <tr>
      <td><b>Tour Program:</b> ${e(draft.tourName)}</td>
      <td><b>Date service:</b> ${e(draft.serviceDate)}</td>
    </tr>
    <tr>
      <td><b>Customer:</b> ${e(draft.touristName)}</td>
      <td><b>Confirm by:</b> ${e(c.confirmBy)}</td>
    </tr>
    <tr>
      <td><b>Hotel:</b> ${e(draft.hotelName)}</td>
      <td>Contact No.${e(c.contactNo)}</td>
    </tr>
    <tr>
      <td colspan="2"><b>Agency name:</b> ${e(c.agencyName)}</td>
    </tr>
  </table>
  <table class="prices">
    <tr><td>Adult: ${e(people)} ${personLabel(people)} / Price: ${e(draft.price)} X ${e(people)} THB</td></tr>
    <tr><td>Child:- Person / Price:- THB</td></tr>
    <tr><td>Infant:- Person / Price:- THB</td></tr>
    <tr><td class="total">Total: ${e(draft.total)} THB</td></tr>
  </table>
</body>
</html>
`;
}

export function htmlFilename(voucherNo: string | undefined): string {
  const slug = String(voucherNo ?? "")
    .replace(/[^\w.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return `tour-voucher-${slug || "report"}.html`;
}
