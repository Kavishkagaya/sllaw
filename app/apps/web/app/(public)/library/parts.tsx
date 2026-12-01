import Link from "next/link";
import { breadcrumbLd, KINDS, type Kind, kindOf, ldJson, type Row } from "@/lib/public-law";

// Shared by the public law pages (public-law #99): the rows, the breadcrumb, the page head.

export { libraryRows } from "@/lib/library";

export const rowsOf = (rows: Row[], k: Kind) => rows.filter((r) => r.kind === k.slug);
export const kindBySlug = (slug: string) => KINDS.find((k) => k.slug === slug)!;

/** Where a law sits: Library / Acts / 1995 (a law of a kind listed by year) or Library / Revised Edition 1980. */
export function lawCrumbs(key: string, year: number | null): [string, string | null][] {
  const k = kindOf(key);
  return [
    ["Library", "/library"],
    [k.name, `/library/${k.slug}`],
    ...(k.list === "years" && year ? ([[String(year), `/library/${k.slug}/${year}`]] as [string, string][]) : []),
  ];
}

/** Structured data for search engines (indexnow-schema #102). */
export function JsonLd({ data }: { data: object }) {
  // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON built by us, `<` escaped (ldJson)
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(data) }} />;
}

/** The visible trail, and the same trail ending at this page as a BreadcrumbList. */
export function Crumbs({ items, current }: { items: [string, string | null][]; current: string }) {
  return (
    <nav aria-label="Breadcrumb" className="text-[13px] text-muted-foreground">
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        {items.map(([t, href], n) => (
          <li key={`${t}${n}`} className="flex items-center gap-1.5">
            {n > 0 && <span aria-hidden>/</span>}
            {href ? (
              <Link href={href} className="hover:text-foreground hover:underline">
                {t}
              </Link>
            ) : (
              <span>{t}</span>
            )}
          </li>
        ))}
      </ol>
      <JsonLd data={breadcrumbLd(items, current)} />
    </nav>
  );
}

export function Head({ crumbs, title, sub }: { crumbs: [string, string | null][]; title: string; sub?: string }) {
  return (
    <>
      <Crumbs items={crumbs} current={title} />
      <h1 className="mt-8 max-w-[800px] text-[30px] leading-[1.12] font-semibold tracking-[-0.02em] sm:text-[40px]">
        {title}
      </h1>
      {sub && <p className="mt-2 max-w-[640px] text-[15px] text-muted-foreground">{sub}</p>}
    </>
  );
}

export const shell = "mx-auto max-w-[1080px] px-4 pt-8 pb-24 sm:px-6";
