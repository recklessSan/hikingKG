import { table, integer } from 'sdk/db';

// SQLite-backed tables (named exports). `npx tgcloud push` registers this
// schema; `npx tgcloud migrate` applies it. From:
// https://core.telegram.org/bots/serverless/  (Quick demo)

export const counters = table('counters', {
  chatId: integer('chat_id').primaryKey(),
  seen:   integer('seen').notNull().default(0),
});
