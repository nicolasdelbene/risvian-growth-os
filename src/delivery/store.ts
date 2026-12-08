import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

// Síncrono (archivo local) o asíncrono (base): `deliver` espera las dos formas.
export interface SentStore {
  has(day: string, text: string): boolean | Promise<boolean>;
  add(day: string, text: string): void | Promise<void>;
}

const digest = (text: string) => createHash("sha256").update(text).digest("hex");

/** Estado local en un JSON `{ "<día>": ["<hash del texto>"] }`. Solo conserva el día en curso. */
export function fileStore(path: string): SentStore {
  const read = (): Record<string, string[]> => {
    if (!existsSync(path)) return {};
    try {
      return JSON.parse(readFileSync(path, "utf8")) as Record<string, string[]>;
    } catch {
      return {};
    }
  };
  return {
    has: (day, text) => (read()[day] ?? []).includes(digest(text)),
    add: (day, text) => {
      const hashes = read()[day] ?? [];
      if (!hashes.includes(digest(text))) hashes.push(digest(text));
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, JSON.stringify({ [day]: hashes }, null, 2));
    },
  };
}
