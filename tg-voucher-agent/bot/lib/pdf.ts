import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { COMPANY, INK, PAX, type Draft, formatPaxLine } from "./voucher.js";

const require = createRequire(import.meta.url);
const PDFDocument = require("pdfkit") as typeof import("pdfkit").default;

const HERE = dirname(fileURLToPath(import.meta.url));
export const LOGO_PATH = join(HERE, "assets", "logo.png");

const ArialPaths = [
  "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
  "/System/Library/Fonts/Supplemental/Arial.ttf",
];
const TimesPaths = [
  "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf",
  "/System/Library/Fonts/Supplemental/Times New Roman.ttf",
];

function firstFile(paths: string[]): string | null {
  return paths.find((p) => existsSync(p)) ?? null;
}

function registerFonts(doc: PDFDocument): { sans: string; serif: string } {
  const arial = firstFile(ArialPaths);
  const times = firstFile(TimesPaths);
  if (arial) doc.registerFont("VoucherSans", arial);
  if (times) doc.registerFont("VoucherSerif", times);
  return {
    sans: arial ? "VoucherSans" : "Helvetica",
    serif: times ? "VoucherSerif" : "Times-Roman",
  };
}

export async function renderVoucherPdf(draft: Draft): Promise<Buffer> {
  const doc = new PDFDocument({ size: "LETTER", margin: 72 });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => {
    chunks.push(chunk);
  });
  const finished = new Promise<void>((resolve, reject) => {
    doc.on("end", () => resolve());
    doc.on("error", (err: Error) => reject(err));
  });

  const fonts = registerFonts(doc);
  const pageW = doc.page.width;
  const left = 72;
  const width = pageW - 144;
  const c = COMPANY;

  if (existsSync(LOGO_PATH)) {
    const logoSize = 108;
    doc.image(LOGO_PATH, (pageW - logoSize) / 2, 36, { fit: [logoSize, logoSize] });
    doc.y = 36 + logoSize + 10;
  } else {
    doc.y = 72;
  }

  doc.font(fonts.sans).fontSize(11).fillColor(INK);
  doc.text(c.address, left, doc.y, { align: "center", width, lineGap: 2 });
  const phoneY = doc.y;
  const phones = `${c.phones} `;
  const phoneW = doc.widthOfString(phones);
  const emailW = doc.widthOfString(c.email);
  const startX = left + (width - phoneW - emailW) / 2;
  doc.text(phones, startX, phoneY, { lineBreak: false });
  doc.fillColor("#1155cc").text(c.email, startX + phoneW, phoneY, { link: `mailto:${c.email}`, underline: true });
  doc.fillColor(INK);
  doc.moveDown(0.7);
  doc.font(fonts.sans).fontSize(30).fillColor("#000000");
  doc.text(c.legalName, left, doc.y, { align: "center", width, lineGap: 2 });
  doc.moveDown(0.2);
  doc.fontSize(24);
  doc.text(c.title, { align: "center", width, lineGap: 2 });
  doc.moveDown(0.85);

  const colGap = 12;
  const leftW = (width - colGap) / 2;
  const rightW = leftW;
  const rightX = left + leftW + colGap;
  let y = doc.y;

  const serifBody = () => doc.font(fonts.serif).fontSize(16).fillColor(INK);
  const pair = (leftText: string, rightText: string, yy: number) => {
    serifBody();
    doc.text(leftText, left, yy, { width: leftW, lineGap: 1 });
    const leftBottom = doc.y;
    serifBody();
    doc.text(rightText, rightX, yy, { width: rightW, lineGap: 1 });
    return Math.max(leftBottom, doc.y) + 8;
  };

  y = pair(`Voucher No.${draft.voucherNo ?? ""}`, "Booking Detail", y);
  y = pair(`Tour Program: ${draft.tourName ?? ""}`, `Date service: ${draft.serviceDate ?? ""}`, y);
  y = pair(`Customer: ${draft.touristName ?? ""}`, `Confirm by: ${c.confirmBy}`, y);
  y = pair(`Hotel: ${draft.hotelName ?? ""}`, `Contact No.${c.contactNo}`, y);

  serifBody();
  doc.text(`Agency name: ${c.agencyLine1}`, rightX, y, { width: rightW, lineGap: 1 });
  doc.text(c.agencyLine2, rightX, doc.y, { width: rightW, lineGap: 1 });
  doc.moveDown(1.6);

  doc.font(fonts.serif).fontSize(11).fillColor(INK);
  for (const p of PAX) {
    doc.text(formatPaxLine(p.id, draft), left, doc.y, { width, lineGap: 4 });
    doc.moveDown(0.65);
  }
  doc.moveDown(0.15);
  doc.fontSize(14);
  doc.text(`Total: ${draft.total ?? ""} THB`, left, doc.y, { width, lineGap: 2 });

  doc.end();
  await finished;
  return Buffer.concat(chunks);
}
