// One-off (indexnow-schema d4): every URL in hulft.app's sitemaps (/sitemap.xml and the library's) to IndexNow, read
// from the corpus the sitemaps are built from (hulft.app's own sitemaps answer a plain client with a 429 challenge). Run by hand, with
// the user's yes; without --send it only counts.
//   cd app/packages/services && NODE_OPTIONS=--network-family-autoselection-attempt-timeout=3000 \
//     pnpm exec tsx --tsconfig ../../apps/web/tsconfig.json --env-file=../../apps/web/.env.local ../../apps/web/scripts/indexnow-all.ts [--send]
import { library } from "@sllaw/api";
import { submitUrls } from "../lib/indexnow";
import { SITEMAPS } from "../lib/library";
import { kindOf, lawUrls, SITE, sitePaths } from "../lib/public-law";

const rows = (await library.laws()).map((l) => ({ kind: kindOf(l.key).slug, year: l.year }));
const urls = sitePaths(rows).map((p) => (p === "/" ? SITE : SITE + p));
for (let shard = 0; shard < SITEMAPS; shard++)
  for (const { key, labels } of await library.sitemap({ shard, of: SITEMAPS }))
    urls.push(
      ...lawUrls(
        key,
        labels.map((label, i) => ({ id: i, label, path: null })),
      ),
    );
console.log(`${urls.length} urls`);
if (process.argv.includes("--send")) console.log("statuses:", (await submitUrls(urls)).join(","));
process.exit(0);
