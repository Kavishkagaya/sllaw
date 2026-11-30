import type { MetadataRoute } from "next";
import { SITEMAPS, sitemapLaws } from "@/lib/library";
import { sectionsOf, slugOf } from "@/lib/public-law";

// The library's sitemaps (public-law d5): /library/sitemap/0.xml ... 3.xml, every law's page and its sections' pages,
// laws split by a hash of their key (each file well under Google's 50,000). robots.txt lists them.
const SITE = "https://hulft.app";

export const revalidate = 604800;
export const generateSitemaps = () => Array.from({ length: SITEMAPS }, (_, id) => ({ id }));

export default async function sitemap({ id }: { id: Promise<string> }): Promise<MetadataRoute.Sitemap> {
  const laws = await sitemapLaws(Number(await id));
  return laws.flatMap(({ key, labels }) => {
    const law = `${SITE}/library/${slugOf(key)}`;
    const secs = sectionsOf(labels.map((label, i) => ({ id: i, label, path: null })));
    return [{ url: law }, ...secs.map((s) => ({ url: `${law}/${encodeURIComponent(s.slug)}` }))];
  });
}
