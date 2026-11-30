import type { MetadataRoute } from "next";
import { libraryRows } from "@/lib/library";
import { KINDS } from "@/lib/public-law";

// Only hulft.app is crawled: staging and previews sit behind Vercel's login (sitemap #95).
const SITE = "https://hulft.app";
const PAGES = ["/", "/coverage", "/pricing", "/privacy", "/terms", "/sign-in", "/sign-up"];

export const revalidate = 604800;

// plus the library's lists (its front page, each kind, each year); its laws and sections are in /library/sitemap/N.xml
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const rows = await libraryRows();
  const years = KINDS.filter((k) => k.list === "years").flatMap((k) =>
    [
      ...new Set(
        rows.filter((r) => r.kind === k.slug && r.year && r.year <= new Date().getFullYear()).map((r) => r.year),
      ),
    ].map((y) => `/library/${k.slug}/${y}`),
  );
  return [...PAGES, "/library", ...KINDS.map((k) => `/library/${k.slug}`), ...years].map((p) => ({
    url: p === "/" ? SITE : SITE + p,
  }));
}
