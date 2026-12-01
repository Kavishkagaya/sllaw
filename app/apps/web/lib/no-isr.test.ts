import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Vercel does no ISR (library-cloudflare #106, user 2026-12-01: crawlers on cached library pages used Hobby's ISR
// writes). A page or route in apps/web may not cache itself on Vercel; static content goes to apps/library.
const ROOT = join(import.meta.dirname, "..");
const BANNED =
  /export\s+const\s+revalidate\b|\bunstable_cache\b|\brevalidateTag\b|\brevalidatePath\b|["']use cache["']|\bcacheLife\b/;

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name === "node_modules" || e.name.startsWith(".")) return [];
    const p = join(dir, e.name);
    return e.isDirectory() ? files(p) : /\.(ts|tsx)$/.test(e.name) && !e.name.endsWith(".test.ts") ? [p] : [];
  });
}

describe("apps/web", () => {
  it("uses no ISR or data cache", () => {
    const hits = files(ROOT).filter((f) => BANNED.test(readFileSync(f, "utf8")));
    expect(hits.map((f) => f.slice(ROOT.length + 1))).toEqual([]);
  });
});
