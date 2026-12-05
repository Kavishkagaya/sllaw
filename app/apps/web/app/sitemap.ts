import type { MetadataRoute } from "next";
import { SITE, sitePaths } from "@/lib/public-law";

// Only hulft.app is crawled: staging answers noindex (proxy.ts; sitemap #95, cloudflare-move #109). The site's pages and the
// library's front and kind pages; the years, laws and sections are in /library/sitemap/N.xml (library-cloudflare #106).
export default function sitemap(): MetadataRoute.Sitemap {
  return sitePaths().map((p) => ({ url: p === "/" ? SITE : SITE + p }));
}
