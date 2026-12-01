// IndexNow (indexnow-schema #102): tells Bing and the other IndexNow engines which library pages are new or changed;
// they share submissions with each other, Google takes no part (indexnow.org/documentation, read 2026-12-01). The key
// is public by design: hulft.app serves it at /<KEY>.txt (app/c83327f527a2e6c62b416491061b4200.txt) so the engines can check that a
// submission comes from the site.
import { library } from "@sllaw/api";
import { INDEXNOW_KEY, lawUrls, SITE } from "@/lib/public-law";

const BATCH = 10_000; // the most one request may carry

/** POST the URLs in batches; each batch's HTTP status (200 or 202 is accepted). */
export async function submitUrls(urls: string[]) {
  const statuses: number[] = [];
  for (let i = 0; i < urls.length; i += BATCH) {
    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host: new URL(SITE).host,
        key: INDEXNOW_KEY,
        keyLocation: `${SITE}/${INDEXNOW_KEY}.txt`,
        urlList: urls.slice(i, i + BATCH),
      }),
    });
    statuses.push(res.status);
  }
  return statuses;
}

/** The pages of the laws a publish replaced (their page and every section), sent from hulft.app only: staging,
 *  previews and local dev send nothing. Logged, never thrown: the pages also reach Bing through the sitemaps. */
export async function pingLaws(keys: string[]) {
  if (process.env.VERCEL_ENV !== "production" || !keys.length) return;
  try {
    const urls: string[] = [];
    for (let i = 0; i < keys.length; i += 8) {
      const docs = await Promise.all(keys.slice(i, i + 8).map((key) => library.contents({ key })));
      for (const d of docs) if (d) urls.push(...lawUrls(d.key, d.chunks));
    }
    const statuses = await submitUrls(urls);
    console.log(`indexnow: ${urls.length} urls for ${keys.length} laws, status ${statuses.join(",")}`);
  } catch (e) {
    console.error("indexnow: failed", e);
  }
}
