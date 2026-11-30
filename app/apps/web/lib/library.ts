// The public library's data (public-law #99), read on the server only and cached: each law's pages share one read
// of its contents, a page is built on its first visit and served from the cache after. The nightly publish calls
// /api/library/revalidate with the laws it replaced: their tag (`law:<key>`) and `library` (the lists, sitemaps) are
// marked stale and rebuilt on the next visit; everything else stays. Every entry also expires after a week.
import { library } from "@sllaw/api";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { lawName, titleCase } from "@/lib/law";
import { joinPieces, kindOf, officialSource, type Row, sectionOf, slugOf } from "@/lib/public-law";

export const WEEK = 604_800;
/** Part of every cache key: bump it when a cached value changes shape, so no deploy reads an older entry (Vercel's
 *  data cache outlives deploys). */
const V = "2";
export const LIBRARY = "library";
export const lawTag = (key: string) => `law:${key}`;

/** Every law as a listing row (key, title, year, kind): one small query, shared by every list page. */
export const libraryRows = unstable_cache(
  async (): Promise<Row[]> =>
    (await library.laws()).map((l) => ({
      slug: slugOf(l.key),
      title: titleCase((l.title ?? lawName(l.key)).trim()),
      name: lawName(l.key),
      year: l.year,
      kind: kindOf(l.key).slug,
    })),
  ["library-rows", V],
  { tags: [LIBRARY], revalidate: WEEK },
);

/** A law's contents: its chunks' labels and paths (no text). A key not in the listing is refused before any query or
 *  cache write, so made-up addresses cost nothing (security M1). */
export const lawContents = async (key: string) => {
  const slug = slugOf(key);
  if (!(await libraryRows()).some((r) => r.slug === slug)) return null;
  return unstable_cache(() => library.contents({ key }), ["law-contents", V, key], {
    tags: [lawTag(key)],
    revalidate: WEEK,
  })();
};

/** One section's page data: its text (from R2), its neighbours, and its counts (numbers only: which laws amend it
 *  and which judgments cite it are never read here, so a signed-out page cannot carry them). Not a cache entry of its
 *  own: the page is (ISR), and it is tagged through lawContents; react's cache shares one read between the page and
 *  its metadata. */
export const lawSection = cache(async (key: string, slug: string) => {
  const doc = await lawContents(key);
  const s = doc && sectionOf(doc.chunks, slug);
  if (!doc || !s) return null;
  const [texts, counts] = await Promise.all([
    library.texts({ parts: doc.parts, refs: s.pieces.map(({ uuid, part }) => ({ uuid, part })) }),
    library.counts({ key, label: s.head.label, chunkId: s.head.id }),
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

/** The library sitemaps: laws are split by a hash of their key into this many files (~81,000 section URLs, under
 *  Google's 50,000 a file). */
export const SITEMAPS = 4;
export const sitemapLaws = (shard: number) =>
  unstable_cache(() => library.sitemap({ shard, of: SITEMAPS }), ["library-sitemap", V, String(shard)], {
    tags: [LIBRARY],
    revalidate: WEEK,
  })();
