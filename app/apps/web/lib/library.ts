// The public library's data (public-law #99), read on the server only and cached: each law's pages share one read
// of its contents, a page is built on its first visit and served from the cache after. The nightly publish calls
// /api/library/revalidate with the laws it replaced: their tag (`law:<key>`) and `library` (the lists, sitemaps) are
// marked stale and rebuilt on the next visit; everything else stays. Every entry also expires after a week.
import { library } from "@sllaw/api";
import { unstable_cache } from "next/cache";
import { lawName, titleCase } from "@/lib/law";
import { joinPieces, kindOf, type Row, sectionOf, slugOf } from "@/lib/public-law";

export const WEEK = 604_800;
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
  ["library-rows"],
  { tags: [LIBRARY], revalidate: WEEK },
);

/** A law's contents: its chunks' labels and paths (no text) and its official PDF, if any. */
export const lawContents = (key: string) =>
  unstable_cache(() => library.contents({ key }), ["law-contents", key], { tags: [lawTag(key)], revalidate: WEEK })();

/** One section's page data: its text (from R2), its neighbours, and its counts (numbers only: which laws amend it
 *  and which judgments cite it are never read here, so a signed-out page cannot carry them). */
export const lawSection = (key: string, slug: string) =>
  unstable_cache(
    async () => {
      const doc = await lawContents(key);
      const s = doc && sectionOf(doc.chunks, slug);
      if (!doc || !s) return null;
      // a consolidated Constitution's Article is the 1978 Article of that number: judgments and amendments are
      // linked to the 1978 text, so its counts and work are read there (Article 126: 0 on the 21st edition, 327 there)
      const base = key.startsWith("constitution:") ? await lawContents("constitution") : null;
      const workId = (base && sectionOf(base.chunks, slug)?.head.id) ?? s.head.id;
      const [texts, counts] = await Promise.all([
        library.texts({ parts: doc.parts, refs: s.pieces.map(({ uuid, part }) => ({ uuid, part })) }),
        library.counts({ chunkId: workId }),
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
        pdf: doc.pdf,
        head: { ...strip(s.head), slug: s.head.slug },
        prev: s.prev && { ...strip(s.prev), slug: s.prev.slug },
        next: s.next && { ...strip(s.next), slug: s.next.slug },
        workId,
        text: joinPieces(texts),
        counts,
      };
    },
    ["law-section", key, slug],
    { tags: [lawTag(key)], revalidate: WEEK },
  )();

/** The library sitemaps: laws are split by a hash of their key into this many files (~81,000 section URLs, under
 *  Google's 50,000 a file). */
export const SITEMAPS = 4;
export const sitemapLaws = (shard: number) =>
  unstable_cache(() => library.sitemap({ shard, of: SITEMAPS }), ["library-sitemap", String(shard)], {
    tags: [LIBRARY],
    revalidate: WEEK,
  })();
