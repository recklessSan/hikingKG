import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { formatPrintHtml, formatTelegram } from "../lib/voucher.js";

export default defineTool({
  description:
    "Render a Marlin Krabi tour voucher from the eight fields. Does not send Telegram messages.",
  execution: "server",
  effect: "read",
  inputSchema: z.object({
    voucherNo: z.string(),
    tourName: z.string(),
    touristName: z.string(),
    hotelName: z.string(),
    serviceDate: z.string(),
    people: z.number().int().positive(),
    price: z.string(),
    total: z.string(),
  }),
  async execute(fields) {
    return {
      telegramHtml: formatTelegram(fields),
      printHtml: formatPrintHtml(fields),
    };
  },
});
