import type { MetadataRoute } from "next";
import { SITE, sitePaths } from "@/lib/public-law";

// Only hulft.app is crawled: staging and previews sit behind Vercel's login (sitemap #95). The site's pages and the
// library's front and kind pages; the years, laws and sections are in /library/sitemap/N.xml (library-cloudflare #106).
export default function sitemap(): MetadataRoute.Sitemap {
  return sitePaths().map((p) => ({ url: p === "/" ? SITE : SITE + p }));
}
