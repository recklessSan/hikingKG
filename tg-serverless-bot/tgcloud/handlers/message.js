// handlers/message.js — runs on each `message` update.
// Filename = Telegram update type. Default export receives the Message payload.

import { db } from 'sdk';
import { sql } from 'sdk/db';
import { counters } from '../schema.js';
import { reply } from '../lib/reply.js';

function isStartCommand(text) {
  if (typeof text !== 'string') return false;
  return text === '/start' || text.startsWith('/start@') || text.startsWith('/start ');
}

export default async function (message) {
  const chatId = message.chat.id;
  const text = message.text ?? '';

  const [row] = await db.insert(counters)
    .values({ chatId, seen: 1 })
    .onConflictDoUpdate({
      target: counters.chatId,
      set: { seen: sql`${counters.seen} + 1` },
    })
    .returning()
    .run();

  if (isStartCommand(text)) {
    await reply(
      chatId,
      `Hello! Send any text and I will echo it.\nI've seen ${row.seen} message(s) from you.`,
    );
    return;
  }

  await reply(
    chatId,
    `You said: ${message.text ?? '(no text)'}\n(seen ${row.seen} message(s))`,
  );
}
