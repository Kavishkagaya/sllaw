import type { MetadataRoute } from "next";
import { SITEMAPS } from "@/lib/public-law";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    // the site's pages, and the library's sections in their own files (public-law d5)
    sitemap: [
      "https://hulft.app/sitemap.xml",
      ...Array.from({ length: SITEMAPS }, (_, i) => `https://hulft.app/library/sitemap/${i}.xml`),
    ],
  };
}
