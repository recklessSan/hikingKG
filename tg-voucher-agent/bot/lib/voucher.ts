// Labels, fonts, and passenger lines from the public Google Doc template:
// https://docs.google.com/document/d/1t3yadVEKut9uLg2qA0peua0D94dz6nDopzGOY74VQCs/export?format=html
// Categories on the form: Adult, Child, Infant (blank lines stay "-").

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
  agencyLine1: "Marlin Krabi",
  agencyLine2: "CO.LTD (FAT CAT TOUR)",
};

export const INK = "#642b62";

export type PaxId = "adult" | "child" | "infant";

export const PAX = [
  { id: "adult", label: "Adult", plural: "Adults" },
  { id: "child", label: "Child", plural: "Children" },
  { id: "infant", label: "Infant", plural: "Infants" },
] as const;

export type PaxLine = { count?: number; price?: string };

export type Draft = {
  voucherNo?: string;
  tourName?: string;
  touristName?: string;
  hotelName?: string;
  serviceDate?: string;
  calMonth?: string;
  categories?: PaxId[];
  adult?: PaxLine;
  child?: PaxLine;
  infant?: PaxLine;
  total?: string;
};

export function paxMeta(id: PaxId) {
  return PAX.find((p) => p.id === id)!;
}

export function selectedCategories(draft: Draft): PaxId[] {
  const list = draft.categories === undefined ? (["adult"] as PaxId[]) : draft.categories;
  const order: PaxId[] = ["adult", "child", "infant"];
  return order.filter((id) => list.includes(id));
}

export function toggleCategory(draft: Draft, id: PaxId): PaxId[] {
  const set = new Set(selectedCategories(draft));
  if (set.has(id)) set.delete(id);
  else set.add(id);
  const order: PaxId[] = ["adult", "child", "infant"];
  return order.filter((x) => set.has(x));
}

const BASE_STEPS = ["tourName", "touristName", "hotelName", "serviceDate", "categories"] as const;

export function wizardSteps(draft: Draft): string[] {
  const steps: string[] = [...BASE_STEPS];
  for (const id of selectedCategories(draft)) {
    steps.push(`${id}Count`, `${id}Price`);
  }
  steps.push("total");
  return steps;
}

export function nextStepId(current: string, draft: Draft): string | null {
  const steps = wizardSteps(draft);
  const i = steps.indexOf(current);
  if (i >= 0) return steps[i + 1] ?? null;
  const full = wizardSteps({ ...draft, categories: ["adult", "child", "infant"] });
  const j = full.indexOf(current);
  if (j < 0) return steps[0] ?? null;
  for (let k = j + 1; k < full.length; k += 1) {
    const cand = full[k];
    if (cand && steps.includes(cand)) return cand;
  }
  return null;
}

export function parsePaxCountStep(step: string): PaxId | null {
  const m = /^(adult|child|infant)Count$/.exec(step);
  return m ? (m[1] as PaxId) : null;
}

export function parsePaxPriceStep(step: string): PaxId | null {
  const m = /^(adult|child|infant)Price$/.exec(step);
  return m ? (m[1] as PaxId) : null;
}

export function formatAmount(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

export function parsePeople(text: string, allowZero = false): { value: number } | { error: string } {
  const n = Number(String(text).trim().replace(/[^\d.-]/g, ""));
  const min = allowZero ? 0 : 1;
  if (!Number.isInteger(n) || n < min || n > 999) {
    return { error: allowZero ? "Send a whole number, e.g. 0, 1 or 2." : "Send a whole number of people, e.g. 1 or 2." };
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
  let sum = 0;
  let any = false;
  for (const id of selectedCategories(draft)) {
    const line = draft[id];
    const count = Number(line?.count);
    const price = Number(String(line?.price ?? "").replace(/,/g, ""));
    if (!Number.isFinite(count) || count <= 0 || !Number.isFinite(price)) return null;
    sum += count * price;
    any = true;
  }
  return any ? formatAmount(sum) : null;
}

export function parseStep(stepId: string, text: string): { value: string | number } | { error: string } {
  const raw = String(text ?? "").trim();
  if (!raw) return { error: "Please send a value, or /cancel." };
  const countId = parsePaxCountStep(stepId);
  if (countId) return parsePeople(raw, countId !== "adult");
  if (parsePaxPriceStep(stepId) || stepId === "total") return parseAmount(raw);
  if (raw.length > 200) return { error: "That is too long (max 200 characters)." };
  return { value: raw };
}

export function personLabel(n: number | string | undefined): string {
  return Number(n) === 1 ? "Person" : "Persons";
}

export function formatPaxLine(id: PaxId, draft: Draft): string {
  const meta = paxMeta(id);
  const line = draft[id];
  const count = Number(line?.count);
  if (!Number.isFinite(count) || count <= 0 || !line?.price) {
    return `${meta.label}:-      Person / Price:-            THB`;
  }
  return `${meta.label}: ${count}      ${personLabel(count)} / Price:   ${line.price} X ${count}  THB`;
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function formatTelegram(draft: Draft): string {
  const c = COMPANY;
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
    ...PAX.map((p) => e(formatPaxLine(p.id, draft))),
    `<b>Total: ${e(draft.total)} THB</b>`,
  ].join("\n");
}

export function pdfFilename(voucherNo: string | undefined): string {
  const slug = String(voucherNo ?? "")
    .replace(/[^\w.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return `tour-voucher-${slug || "report"}.pdf`;
}
