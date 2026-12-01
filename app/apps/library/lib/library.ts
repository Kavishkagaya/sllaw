// The public library's data at render time (library-cloudflare #106): read once per build from kb and R2 through
// @sllaw/services, never at request time. LIBRARY_LAWS (comma-separated kb keys) limits the law and section pages to those
// laws (the nightly publish's changed laws); the lists and sitemaps always cover every law.
//
// Every read is kept for the whole build process (memo), not per page as React's cache() would: a law of 800 sections
// would otherwise read its contents 800 times, and Neon's egress is metered (CLAUDE.md, Rules).
import { getChunkTexts, getLawContents, getLawList, getSectionCounts, getSitemapLaws } from "@sllaw/services";
import { lawName, titleCase } from "@/lib/law";
import { joinPieces, kindOf, officialSource, type Row, SITEMAPS, sectionOf, slugOf } from "@/lib/public-law";

/** One call per distinct arguments for the life of the process; a failed call is forgotten so it can be retried. */
function memo<A extends unknown[], R>(fn: (...a: A) => Promise<R>) {
  const seen = new Map<string, Promise<R>>();
  return (...a: A): Promise<R> => {
    const k = JSON.stringify(a);
    let p = seen.get(k);
    if (!p) {
      p = fn(...a).catch((e) => {
        seen.delete(k);
        throw e;
      });
      seen.set(k, p);
    }
    return p;
  };
}

/** Three tries, 2 s then 8 s apart: ampere's network drops for seconds at a time (CLAUDE.md, Known issues). */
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

const lawList = memo(() => retry(() => getLawList()));

/** Every law as a listing row (key, title, year, kind): one small query, shared by every page of the build. */
export const libraryRows = memo(
  async (): Promise<Row[]> =>
    (await lawList()).map((l) => ({
      slug: slugOf(l.key),
      title: titleCase((l.title ?? lawName(l.key)).trim()),
      name: lawName(l.key),
      year: l.year,
      kind: kindOf(l.key).slug,
    })),
);

/** The laws whose own pages this build renders: LIBRARY_LAWS, or every law. */
export const renderedLaws = memo(async (): Promise<string[]> => {
  const only = (process.env.LIBRARY_LAWS ?? "")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
  const all = (await lawList()).map((l) => l.key);
  return only.length ? all.filter((k) => only.includes(k)) : all;
});

/** A law's contents: its chunks' labels and paths (no text). A key not in the listing is null. */
export const lawContents = memo(async (key: string) => {
  const slug = slugOf(key);
  if (!(await libraryRows()).some((r) => r.slug === slug)) return null;
  return retry(() => getLawContents(key));
});

/** One section's page data: its text (from R2), its neighbours, and its counts (numbers only: which laws amend it
 *  and which judgments cite it are never read here, so the page cannot carry them). */
export const lawSection = memo(async (key: string, slug: string) => {
  const doc = await lawContents(key);
  const s = doc && sectionOf(doc.chunks, slug);
  if (!doc || !s) return null;
  const [texts, counts] = await Promise.all([
    getChunkTexts(
      doc.parts,
      s.pieces.map(({ uuid, part }) => ({ uuid, part })),
    ),
    retry(() => getSectionCounts(key, s.head.label, s.head.id)),
  ]);
  const strip = <T extends { id: number; label: string | null; path: string | null }>(c: T) => ({
    id: c.id,
    label: c.label,
    path: c.path,
  });
  return {
    key,
    title: doc.title,
    year: doc.year,
    source: officialSource(doc.sourceUrl),
    head: { ...strip(s.head), slug: s.head.slug },
    prev: s.prev && { ...strip(s.prev), slug: s.prev.slug },
    next: s.next && { ...strip(s.next), slug: s.next.slug },
    text: joinPieces(texts),
    counts,
  };
});

/** The library sitemaps: laws are split by a hash of their key into SITEMAPS files (~86,000 section URLs, under
 *  Google's 50,000 a file). robots.txt (apps/web) lists them. */
export { SITEMAPS };
export const sitemapLaws = (shard: number) => retry(() => getSitemapLaws(shard, SITEMAPS));
