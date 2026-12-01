import type { MetadataRoute } from "next";
import { libraryRows } from "@/lib/library";
import { SITE, sitePaths } from "@/lib/public-law";

// Only hulft.app is crawled: staging and previews sit behind Vercel's login (sitemap #95).

export const revalidate = 604800;

// plus the library's lists (its front page, each kind, each year); its laws and sections are in /library/sitemap/N.xml
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return sitePaths(await libraryRows()).map((p) => ({ url: p === "/" ? SITE : SITE + p }));
}
