import { db } from 'sdk';
import { eq, sql } from 'sdk/db';
import { sessions } from '../schema.js';

export async function loadSession(chatId) {
  return db.select().from(sessions).where(eq(sessions.chatId, chatId)).get();
}

export async function saveSession(chatId, step, draft) {
  const now = sql`(unixepoch())`;
  const payload = {
    chatId,
    step,
    draft: draft ?? {},
    updated: now,
  };
  await db.insert(sessions)
    .values(payload)
    .onConflictDoUpdate({
      target: sessions.chatId,
      set: { step, draft: draft ?? {}, updated: now },
    })
    .run();
}

export async function clearSession(chatId) {
  await db.delete(sessions).where(eq(sessions.chatId, chatId)).run();
}
