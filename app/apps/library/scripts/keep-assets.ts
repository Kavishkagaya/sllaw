// Before `wrangler deploy` (scripts/deploy.sh): carry the previous generation of assets into the new deploy.
// Pages already in R2 ask for the old file names until the new render is uploaded, and a Worker deploy replaces its
// whole asset set, so the old files are fetched back from the live Worker (names in library/.assets.json) and
// shipped again beside the new ones: the library never has pages whose scripts are gone (library-cloudflare #106).
// Usage: tsx scripts/keep-assets.ts deploy/library
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { getJson, r2Store } from "@sllaw/storage";

// the live site: the Worker's workers.dev address is off (outside the zone's rate limit)
const WORKER = process.env.LIBRARY_WORKER_URL ?? "https://hulft.app";
const dir = process.argv[2]!;
const store = r2Store({
  ...process.env,
  R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
  R2_ACCESS_KEY_ID: process.env.LIBRARY_R2_ACCESS_KEY_ID,
  R2_SECRET_ACCESS_KEY: process.env.LIBRARY_R2_SECRET_ACCESS_KEY,
  R2_FILES_BUCKET: process.env.LIBRARY_BUCKET,
});
const old = (await getJson<string[]>(store, "library/.assets.json")) ?? [];
let kept = 0;
for (const path of old) {
  const file = join(dir, path);
  if (existsSync(file)) continue;
  const r = await fetch(`${WORKER}/library${path}`);
  if (!r.ok) throw new Error(`keep-assets: ${path}: ${r.status} from the live Worker`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  kept++;
}
console.log(`library keep-assets: ${old.length} previous, ${kept} carried over`);
