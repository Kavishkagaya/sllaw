import type { MetadataRoute } from "next";

// Only hulft.app is crawled: staging and previews sit behind Vercel's login (sitemap #95).
const SITE = "https://hulft.app";
const PAGES = ["/", "/coverage", "/pricing", "/privacy", "/terms", "/sign-in", "/sign-up"];

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map((p) => ({ url: p === "/" ? SITE : SITE + p }));
}
