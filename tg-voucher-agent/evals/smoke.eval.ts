import { defineEval, includes } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["smoke"],
  description: "Playground turns call preview_voucher for a filled Marlin voucher.",
  async test(t) {
    await t.send(
      'Preview a Marlin Krabi voucher: Voucher No. 15/732, Tour Program Hong Islands, Customer Anatolii, Hotel Green Haven Villas Krabi, Date service 5/12/2026, 1 adult, price 1000, total 1000.',
    );
    t.succeeded();
    t.calledTool("preview_voucher");
    t.check(t.reply, includes(/Tour Voucher|Hong Islands|1000/));
  },
});
