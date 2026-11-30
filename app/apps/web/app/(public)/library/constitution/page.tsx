import Link from "next/link";
import { titleCase } from "@/lib/law";
import { lawContents } from "@/lib/library";
import { contentsOf, keyOf, partName, sectionName, slugOf, splitPath } from "@/lib/public-law";
import { Head, libraryRows, shell } from "../parts";

// (public-law #99) the Constitution as most recently consolidated, Chapter by Chapter, beside its other editions
// and the Amendments.
export const revalidate = 604800;
export const metadata = {
  title: "The Constitution of Sri Lanka, Article by Article",
  description:
    "The 1978 Constitution of Sri Lanka, each consolidated edition and the Amendments, Article by Article from the official texts.",
};

export default async function ConstitutionPage() {
  const rows = await libraryRows();
  const editions = rows
    .filter((r) => r.slug.startsWith("constitution"))
    // 1978 as enacted first, then the consolidations up to the 17th ... 21st
    .sort((a, b) =>
      a.slug === "constitution-1978"
        ? -1
        : b.slug === "constitution-1978"
          ? 1
          : a.slug.localeCompare(b.slug, undefined, { numeric: true }),
    );
  const amendments = rows
    .filter((r) => r.slug.startsWith("amendment"))
    .sort((a, b) => a.slug.localeCompare(b.slug, undefined, { numeric: true }));
  const latest = editions.at(-1);
  const latestKey = latest && keyOf(latest.slug);
  const doc = latestKey ? await lawContents(latestKey) : null;
  const key = doc?.key ?? "constitution";
  return (
    <main className={shell}>
      <Head
        crumbs={[["Library", "/library"]]}
        title="The Constitution of Sri Lanka"
        sub={
          latest ? `${titleCase(latest.title)}. Earlier editions and the Amendments are listed beside it.` : undefined
        }
      />
      <div className="mt-10 grid gap-12 border-t pt-8 lg:grid-cols-[minmax(0,1fr)_260px]">
        <div className="space-y-10">
          {doc &&
            contentsOf(doc.chunks).map((g, n) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: chapters are in a fixed order
              <section key={n}>
                <h2 className="font-law text-[17px] text-muted-foreground italic">{g.part ? partName(g.part) : ""}</h2>
                <ol className="mt-2 divide-y border-y">
                  {g.secs.map((s) => (
                    <li key={s.id}>
                      <Link
                        href={`/library/${slugOf(key)}/${encodeURIComponent(s.slug)}`}
                        className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3 px-1 py-2.5 hover:bg-accent"
                      >
                        <span className="font-law font-semibold text-[#7d1d2c] tabular-nums dark:text-[#e6a9b3]">
                          {s.label}
                        </span>
                        <span className="text-[15px]">{splitPath(s.path).note ?? sectionName(key, s)}</span>
                      </Link>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
        </div>
        <aside className="space-y-8 text-[15px] lg:sticky lg:top-24 lg:self-start">
          <div>
            <h2 className="font-semibold">Editions</h2>
            <ul className="mt-2 space-y-1.5">
              {editions.map((e) => (
                <li key={e.slug}>
                  <Link
                    href={`/library/${e.slug}`}
                    className="text-muted-foreground hover:text-foreground hover:underline"
                  >
                    {(e.title.match(/\(([^)]*)\)\s*$/)?.[1] ?? e.title).replace(/^./, (c) => c.toUpperCase())}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="font-semibold">Amendments</h2>
            <ul className="mt-2 space-y-1.5">
              {amendments.map((a) => (
                <li key={a.slug}>
                  <Link
                    href={`/library/${a.slug}`}
                    className="text-muted-foreground hover:text-foreground hover:underline"
                  >
                    {a.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </main>
  );
}
