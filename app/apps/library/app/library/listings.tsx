import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/components/link";
import { cn } from "@/lib/utils";
import { FilterList } from "./filter-list";
import { Head, kindBySlug, libraryRows, rowsOf, shell } from "./parts";

// The listing pages a kind opens (PREVIEW, public-law): a year map, a year's list, an A-Z list.

/** A kind's list in search results: "Acts of Sri Lanka", with how many and how they are listed. */
export async function kindMetadata(kind: string): Promise<Metadata> {
  const k = kindBySlug(kind);
  const n = rowsOf(await libraryRows(), k).length;
  const how = k.list === "years" ? "by the year they were passed" : "A to Z by title, with the chapter number";
  return {
    title: `${k.name}, Sri Lanka`,
    description: `${n.toLocaleString()} ${k.name.split(",")[0]?.toLowerCase()} of Sri Lanka, ${how}, each section by section from the official texts.`,
  };
}

/** One year's list in search results: "Acts of 1995", with the count. */
export async function yearMetadata(kind: string, year: string): Promise<Metadata> {
  const k = kindBySlug(kind);
  const n = rowsOf(await libraryRows(), k).filter((r) => String(r.year) === year).length;
  const what = k.name.split(",")[0];
  return {
    title: `${what} of ${year}, Sri Lanka`,
    description: `The ${n} ${what?.toLowerCase()} of Sri Lanka passed in ${year}, each section by section from the official texts.`,
  };
}

/** Acts, Laws: every year as a cell with its count, a decade to a row; a year with none is shown, dimmed. */
export async function YearsPage({ kind }: { kind: string }) {
  const k = kindBySlug(kind);
  const rows = rowsOf(await libraryRows(), k);
  const per = new Map<number, number>();
  // a year after this one is a misread number in the source (one Act reads 2102, 2026-11-30): not on the map
  const now = new Date().getFullYear();
  for (const r of rows) if (r.year && r.year <= now) per.set(r.year, (per.get(r.year) ?? 0) + 1);
  const ys = [...per.keys()];
  const first = Math.floor(Math.min(...ys) / 10) * 10;
  const last = Math.max(...ys);
  const decades: number[] = [];
  for (let d = Math.floor(last / 10) * 10; d >= first; d -= 10) decades.push(d);
  return (
    <main className={shell}>
      <Head
        crumbs={[["Library", "/library"]]}
        title={k.name}
        sub={`${rows.length.toLocaleString()} ${k.name.split(",")[0]?.toLowerCase()}, by the year they were passed. Pick a year.`}
      />
      <div className="mt-10 space-y-2">
        {decades.map((d) => (
          <div key={d} className="grid grid-cols-[4rem_minmax(0,1fr)] items-center gap-4">
            <span className="font-law text-[15px] text-muted-foreground italic">{d}s</span>
            <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
              {Array.from({ length: 10 }, (_, i) => d + i).map((y) => {
                const n = per.get(y) ?? 0;
                return n ? (
                  <Link
                    key={y}
                    href={`/library/${k.slug}/${y}`}
                    className="rounded-md border bg-card px-2 py-2 hover:border-[#7d1d2c] hover:bg-accent dark:hover:border-[#e6a9b3]"
                  >
                    <span className="block text-[15px] font-medium tabular-nums">{y}</span>
                    <span className="block text-[12px] text-muted-foreground tabular-nums">{n}</span>
                  </Link>
                ) : (
                  <span
                    key={y}
                    className={cn("rounded-md px-2 py-2 text-[15px] text-muted-foreground/40 tabular-nums")}
                  >
                    {y}
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}

/** One year's laws of a kind, filterable. */
export async function YearPage({ kind, year }: { kind: string; year: string }) {
  const k = kindBySlug(kind);
  const rows = rowsOf(await libraryRows(), k).filter((r) => String(r.year) === year);
  if (!rows.length) notFound();
  rows.sort((a, b) => Number(a.name.match(/\d+/)?.[0]) - Number(b.name.match(/\d+/)?.[0]));
  return (
    <main className={shell}>
      <Head
        crumbs={[
          ["Library", "/library"],
          [k.name, `/library/${k.slug}`],
        ]}
        title={`${k.name.split(",")[0]} of ${year}`}
        sub={`${rows.length} passed in ${year}, in the order of their numbers.`}
      />
      <div className="mt-8">
        <FilterList rows={rows} placeholder={`Find one of ${year}'s ${k.name.split(",")[0]?.toLowerCase()}`} />
      </div>
    </main>
  );
}

/** A Revised Edition: A to Z by title, a letter bar to jump, the chapter number beside each. */
export async function AzPage({ kind }: { kind: string }) {
  const k = kindBySlug(kind);
  const rows = rowsOf(await libraryRows(), k).sort((a, b) => a.title.localeCompare(b.title));
  const letters = [...new Set(rows.map((r) => r.title[0]?.toUpperCase()).filter(Boolean))] as string[];
  return (
    <main className={shell}>
      <Head
        crumbs={[["Library", "/library"]]}
        title={k.name}
        sub={`${rows.length} chapters, A to Z by title. The chapter number is on the right.`}
      />
      <nav aria-label="Letters" className="mt-8 flex flex-wrap gap-1">
        {letters.map((l) => (
          <a
            key={l}
            href={`#${l}`}
            className="grid size-9 place-items-center rounded-md border text-[15px] hover:bg-accent"
          >
            {l}
          </a>
        ))}
      </nav>
      <div className="mt-8 space-y-10">
        {letters.map((l) => (
          <section key={l} id={l} className="scroll-mt-24 grid gap-3 md:grid-cols-[4rem_minmax(0,1fr)] md:gap-8">
            <h2 className="font-law text-[32px] leading-none text-[#7d1d2c] dark:text-[#e6a9b3]">{l}</h2>
            <FilterRowsStatic rows={rows.filter((r) => r.title[0]?.toUpperCase() === l)} />
          </section>
        ))}
      </div>
    </main>
  );
}

function FilterRowsStatic({ rows }: { rows: Awaited<ReturnType<typeof libraryRows>> }) {
  return (
    <ol className="divide-y border-y">
      {rows.map((r) => (
        <li key={r.slug}>
          <Link
            href={`/library/${r.slug}`}
            className="flex items-baseline justify-between gap-6 px-1 py-2.5 hover:bg-accent"
          >
            <span className="text-[15px] leading-snug">{r.title}</span>
            <span className="shrink-0 text-[13px] text-muted-foreground tabular-nums">
              {r.name.replace(/\s*\(1956 ed\.\)/, "")}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
