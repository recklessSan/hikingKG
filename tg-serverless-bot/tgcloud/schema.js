import { table, integer, text, json, index, sql } from 'sdk/db';

export const sessions = table('sessions', {
  chatId:  integer('chat_id').primaryKey(),
  step:    text('step').notNull(),
  draft:   json('draft').notNull().default({}),
  updated: integer('updated_at', { mode: 'timestamp' }).default(sql`(unixepoch())`),
});

export const vouchers = table('vouchers', {
  id:          integer('id').primaryKey({ autoIncrement: true }),
  chatId:      integer('chat_id').notNull(),
  voucherNo:   text('voucher_no').notNull(),
  tourName:    text('tour_name').notNull(),
  touristName: text('tourist_name').notNull(),
  hotelName:   text('hotel_name').notNull(),
  serviceDate: text('service_date').notNull(),
  people:      integer('people').notNull(),
  price:       text('price').notNull(),
  total:       text('total').notNull(),
  created:     integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`),
}, (t) => ({
  chatIdx: index('idx_vouchers_chat').on(t.chatId),
}));
