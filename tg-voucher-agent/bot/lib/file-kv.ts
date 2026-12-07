import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { KvStore } from "./wizard.js";

export function createFileKv(filePath: string): KvStore {
  mkdirSync(dirname(filePath), { recursive: true });
  let data: Record<string, unknown> = load(filePath);

  function persist(): void {
    const tmp = `${filePath}.tmp`;
    writeFileSync(tmp, JSON.stringify(data), "utf8");
    renameSync(tmp, filePath);
  }

  return {
    async get(key) {
      return data[key];
    },
    async put(key, value) {
      data[key] = value;
      persist();
    },
    async delete(key) {
      delete data[key];
      persist();
    },
  };
}

function load(filePath: string): Record<string, unknown> {
  try {
    const raw = readFileSync(filePath, "utf8");
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // missing or empty store
  }
  return {};
}
