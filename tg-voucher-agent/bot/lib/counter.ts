import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { KvStore } from "./wizard.js";

const TZ = "Asia/Bangkok";

export function counterPath(): string {
  if (process.env.COUNTER_PATH?.trim()) return process.env.COUNTER_PATH.trim();
  const state = process.env.STATE_PATH ?? "/data/kv.json";
  return `${dirname(state)}/vouchers.sqlite`;
}

export function yearPrefix(now = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "2-digit" }).format(now);
}

export function formatVoucherNo(prefix: string, seq: number): string {
  return `${prefix}/${seq}`;
}

function nextSqlite(filePath: string, name: string): number {
  mkdirSync(dirname(filePath), { recursive: true });
  const db = new DatabaseSync(filePath);
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS counters (
      name TEXT PRIMARY KEY,
      value INTEGER NOT NULL
    )`);
    const row = db
      .prepare(
        `INSERT INTO counters(name, value) VALUES(?, 1)
         ON CONFLICT(name) DO UPDATE SET value = value + 1
         RETURNING value`,
      )
      .get(name) as { value: number };
    return row.value;
  } finally {
    db.close();
  }
}

export async function nextVoucherNo(kv: KvStore, filePath = counterPath()): Promise<string> {
  const prefix = yearPrefix();
  const kvKey = `voucher:seq:${prefix}`;
  try {
    const n = nextSqlite(filePath, prefix);
    await kv.put(kvKey, n);
    return formatVoucherNo(prefix, n);
  } catch (err) {
    console.error("sqlite voucher counter failed, using file kv", err);
    const cur = Number(await kv.get(kvKey)) || 0;
    const n = cur + 1;
    await kv.put(kvKey, n);
    return formatVoucherNo(prefix, n);
  }
}
