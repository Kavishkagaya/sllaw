// Record the Worker's deployed assets (library/.assets.json) after `wrangler deploy` (scripts/deploy.sh), so
// scripts/publish.ts can refuse pages that ask for a file the Worker does not have.
import { readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { putJson, r2Store } from "@sllaw/storage";

const dir = process.argv[2]!;
const walk = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const files = walk(dir).map((f) => `/${relative(dir, f)}`);
const store = r2Store({
  ...process.env,
  R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
  R2_ACCESS_KEY_ID: process.env.LIBRARY_R2_ACCESS_KEY_ID,
  R2_SECRET_ACCESS_KEY: process.env.LIBRARY_R2_SECRET_ACCESS_KEY,
  R2_FILES_BUCKET: process.env.LIBRARY_BUCKET,
});
await putJson(store, "library/.assets.json", files);
console.log(`library assets: ${files.length} recorded`);
