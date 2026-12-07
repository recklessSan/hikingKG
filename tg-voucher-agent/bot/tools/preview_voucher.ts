import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { formatTelegram, type Draft } from "../lib/voucher.js";

export default defineTool({
  description:
    "Render a Marlin Krabi tour voucher from the booking fields. Does not send Telegram messages.",
  execution: "server",
  effect: "read",
  inputSchema: z.object({
    voucherNo: z.string(),
    tourName: z.string(),
    touristName: z.string(),
    hotelName: z.string(),
    serviceDate: z.string(),
    people: z.number().int().nonnegative().optional(),
    price: z.string().optional(),
    adults: z.number().int().nonnegative().optional(),
    adultPrice: z.string().optional(),
    children: z.number().int().nonnegative().optional(),
    childPrice: z.string().optional(),
    infants: z.number().int().nonnegative().optional(),
    infantPrice: z.string().optional(),
    total: z.string(),
  }),
  async execute(fields) {
    const adults = fields.adults ?? fields.people ?? 0;
    const adultPrice = fields.adultPrice ?? fields.price;
    const categories: Draft["categories"] = [];
    if (adults > 0) categories.push("adult");
    if ((fields.children ?? 0) > 0) categories.push("child");
    if ((fields.infants ?? 0) > 0) categories.push("infant");
    const draft: Draft = {
      voucherNo: fields.voucherNo,
      tourName: fields.tourName,
      touristName: fields.touristName,
      hotelName: fields.hotelName,
      serviceDate: fields.serviceDate,
      categories,
      adult: { count: adults, price: adultPrice },
      child: { count: fields.children, price: fields.childPrice },
      infant: { count: fields.infants, price: fields.infantPrice },
      total: fields.total,
    };
    return {
      telegramHtml: formatTelegram(draft),
    };
  },
});
