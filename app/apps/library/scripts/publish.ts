// Upload a library build (out/) to R2 (library-cloudflare #106, d7). Run on ampere by scripts/render.sh after
// `next build`; never by hand on a laptop (the pages are production's).
//   - every /library/_next/ file a page asks for must be among the Worker's deployed assets (library/.assets.json,
//     written by scripts/deploy.sh), or nothing is uploaded: a page without its scripts and styles would break
//   - a file goes up only when its MD5 differs from the manifest (library/.manifest.json, key -> md5)
//   - a full build (no LIBRARY_LAWS) also deletes pages no longer rendered; a partial one deletes nothing
//   - LIBRARY_INDEXNOW=1 sends the changed pages to IndexNow (production only)
// Env: R2_ACCOUNT_ID, LIBRARY_BUCKET, LIBRARY_R2_ACCESS_KEY_ID, LIBRARY_R2_SECRET_ACCESS_KEY.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { getJson, putJson, r2Store } from "@sllaw/storage";
import { submitUrls } from "../../web/lib/indexnow";
import { SITE } from "../../web/lib/public-law";

const OUT = join(import.meta.dirname, "..", "out");
const MANIFEST = "library/.manifest.json";
const ASSETS = "library/.assets.json";
const KEEP = new Set([MANIFEST, ASSETS]);

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
}

/** What the Worker serves: every page and sitemap of the build, under its decoded path (worker/index.ts keyOf). */
export function pagesOf(out: string): Map<string, string> {
  const files = new Map<string, string>();
  for (const f of walk(join(out, "library"))) {
    const rel = relative(out, f);
    if (rel.endsWith(".html") || /^library\/sitemap\/\d+\.xml$/.test(rel)) files.set(decodeURIComponent(rel), f);
  }
  files.set("library.html", join(out, "library.html"));
  files.set("library/404.html", join(out, "404.html"));
  return files;
}

/** The /library/_next/ files a page asks for. */
export const assetRefs = (html: string) =>
  // a path inside the page's inline JSON is escaped (\"/library/_next/x.js\"): stop at the backslash too
  [...new Set([...html.matchAll(/\/library(\/_next\/[^"'\s)\\]+)/g)].map((m) => m[1]!))];

const md5 = (b: Buffer) => createHash("md5").update(b).digest("hex");
const typeOf = (key: string) => (key.endsWith(".xml") ? "application/xml; charset=utf-8" : "text/html; charset=utf-8");

/** Three tries, 2 s then 8 s apart: ampere's network drops for seconds at a time (a lone failed PUT aborted a whole upload). */
async function retry<T>(fn: () => Promise<T>): Promise<T> {
  for (let n = 0; ; n++) {
    try {
      return await fn();
    } catch (e) {
      if (n === 2) throw e;
      await new Promise((r) => setTimeout(r, 2000 * 4 ** n));
    }
  }
}

async function pool<T>(items: T[], n: number, fn: (t: T) => Promise<void>) {
  const q = [...items];
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (q.length) await fn(q.shift()!);
    }),
  );
}

async function main() {
  const store = r2Store({
    ...process.env,
    R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID: process.env.LIBRARY_R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.LIBRARY_R2_SECRET_ACCESS_KEY,
    R2_FILES_BUCKET: process.env.LIBRARY_BUCKET,
  });
  const partial = Boolean(process.env.LIBRARY_LAWS?.trim());
  const pages = pagesOf(OUT);
  const deployed = new Set((await getJson<string[]>(store, ASSETS)) ?? []);
  const missing = new Set<string>();
  const bytes = new Map<string, Buffer>();
  for (const [key, f] of pages) {
    const b = readFileSync(f);
    bytes.set(key, b);
    if (key.endsWith(".html")) for (const a of assetRefs(b.toString("utf8"))) if (!deployed.has(a)) missing.add(a);
  }
  if (missing.size) {
    console.error(
      `library publish: ${missing.size} assets the pages ask for are not deployed, e.g. ${[...missing][0]}; nothing uploaded (run scripts/deploy.sh)`,
    );
    process.exit(1);
  }
  const manifest = (await getJson<Record<string, string>>(store, MANIFEST)) ?? {};
  const changed = [...bytes].filter(([k, b]) => manifest[k] !== md5(b)).map(([k]) => k);
  const gone = partial ? [] : Object.keys(manifest).filter((k) => !bytes.has(k) && !KEEP.has(k));
  try {
    await pool(changed, 64, async (k) => {
      const b = bytes.get(k)!;
      await retry(() => store.put(k, new Uint8Array(b), typeOf(k)));
      manifest[k] = md5(b);
    });
    await pool(gone, 16, async (k) => {
      await retry(() => store.deletePrefix(k));
      delete manifest[k];
    });
  } finally {
    // also when a PUT gave up: what went up is recorded, so the retry sends the rest and not everything again
    await putJson(store, MANIFEST, manifest);
  }
  const urls = changed
    .filter((k) => k.endsWith(".html") && k !== "library/404.html")
    .map((k) => `${SITE}/${k.slice(0, -".html".length).split("/").map(encodeURIComponent).join("/")}`);
  const statuses = process.env.LIBRARY_INDEXNOW === "1" && urls.length ? await submitUrls(urls) : [];
  console.log(
    `library publish: ${pages.size} files, ${changed.length} uploaded, ${gone.length} deleted${partial ? " (partial build)" : ""}` +
      (statuses.length ? `, indexnow ${urls.length} urls status ${statuses.join(",")}` : ""),
  );
}

if (process.argv[1] && import.meta.filename === process.argv[1]) await main();
