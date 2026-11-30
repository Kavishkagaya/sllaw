import Link from "next/link";
import { lawName, titleCase } from "@/lib/law";
import { KINDS, type Kind, kindOf, type Row, slugOf } from "@/lib/public-law";
import { serverApi } from "@/trpc/server";

// Shared by the public law pages (PREVIEW, public-law): the rows, the breadcrumb, the page head.

export async function libraryRows(): Promise<Row[]> {
  const laws = await (await serverApi()).corpus.laws();
  return laws.map((l) => ({
    slug: slugOf(l.key),
    title: titleCase((l.title ?? lawName(l.key)).trim()),
    name: lawName(l.key),
    year: l.year,
    kind: kindOf(l.key).slug,
  }));
}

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

export function Crumbs({ items }: { items: [string, string | null][] }) {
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
    </nav>
  );
}

export function Head({ crumbs, title, sub }: { crumbs: [string, string | null][]; title: string; sub?: string }) {
  return (
    <>
      <Crumbs items={crumbs} />
      <h1 className="mt-8 max-w-[800px] text-[30px] leading-[1.12] font-semibold tracking-[-0.02em] sm:text-[40px]">
        {title}
      </h1>
      {sub && <p className="mt-2 max-w-[640px] text-[15px] text-muted-foreground">{sub}</p>}
    </>
  );
}

export const shell = "mx-auto max-w-[1080px] px-4 pt-8 pb-24 sm:px-6";
