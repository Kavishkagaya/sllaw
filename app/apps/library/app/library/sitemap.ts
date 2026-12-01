import type { MetadataRoute } from "next";
import { libraryRows, SITEMAPS, sitemapLaws } from "@/lib/library";
import { lawUrls, SITE, yearPaths } from "@/lib/public-law";

// The library's sitemaps (public-law d5): /library/sitemap/0.xml ... 3.xml, every law's page and its sections' pages,
// laws split by a hash of their key (each file well under Google's 50,000). robots.txt lists them.
export const generateSitemaps = () => Array.from({ length: SITEMAPS }, (_, id) => ({ id }));

export default async function sitemap({ id }: { id: Promise<string> }): Promise<MetadataRoute.Sitemap> {
  const shard = Number(await id);
  const laws = await sitemapLaws(shard);
  // the year lists ride in the first file (library-cloudflare #106: /sitemap.xml reads no library data)
  const years = shard === 0 ? yearPaths(await libraryRows()).map((p) => ({ url: SITE + p })) : [];
  return years.concat(
    laws.flatMap(({ key, labels }) =>
      lawUrls(
        key,
        labels.map((label, i) => ({ id: i, label, path: null })),
      ).map((url) => ({ url })),
    ),
  );
}
