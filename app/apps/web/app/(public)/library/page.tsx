import Link from "next/link";
import { breadcrumbLd, KINDS } from "@/lib/public-law";
import { FindAny } from "./filter-list";
import { JsonLd, libraryRows, rowsOf, shell } from "./parts";

export const metadata = {
  title: "Library: the law of Sri Lanka, section by section",
  description:
    "The Constitution, Acts, Laws and the Revised Editions of Sri Lanka, section by section, from the official texts.",
};
export const revalidate = 604800;

const WHAT: Record<string, string> = {
  constitution: "The 1978 Constitution, each consolidated edition, and the Amendments that made them.",
  acts: "Acts of Parliament by the year they were passed.",
  laws: "Laws of the National State Assembly, 1972 to 1978.",
  "revised-1980": "The Legislative Enactments as revised in 1980, chapter by chapter, A to Z.",
  "revised-1956": "The Legislative Enactments of 1956, chapter by chapter, A to Z.",
};

// PREVIEW (public-law): the library's front page: one way in per kind, and a title search across all of them.
export default async function LibraryPage() {
  const rows = await libraryRows();
  return (
    <main className={shell}>
      <JsonLd data={breadcrumbLd([], "Library")} />
      <h1 className="pt-6 text-[36px] leading-[1.08] font-semibold tracking-[-0.025em] sm:text-[48px]">
        The law of Sri Lanka
      </h1>
      <p className="mt-3 max-w-[560px] text-[17px] text-muted-foreground">
        {rows.length.toLocaleString()} laws, section by section, from the official texts.
      </p>
      <FindAny rows={rows}>
        <ul className="mt-12 divide-y border-y">
          {KINDS.map((k) => {
            const list = rowsOf(rows, k);
            const years = list.map((r) => r.year).filter((y): y is number => !!y && y <= new Date().getFullYear());
            const span = k.list === "years" && years.length ? `${Math.min(...years)} to ${Math.max(...years)}` : null;
            return (
              <li key={k.slug}>
                <Link
                  href={`/library/${k.slug}`}
                  className="group grid gap-1 px-1 py-6 hover:bg-accent sm:grid-cols-[minmax(0,1fr)_auto] sm:items-baseline sm:gap-8"
                >
                  <span>
                    <span className="font-law text-[24px] leading-tight group-hover:underline">{k.name}</span>
                    <span className="mt-1 block text-[15px] text-muted-foreground">{WHAT[k.slug]}</span>
                  </span>
                  <span className="text-[15px] text-muted-foreground tabular-nums sm:text-right">
                    {list.length.toLocaleString()} {list.length === 1 ? "law" : "laws"}
                    {span && <span className="block">{span}</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </FindAny>
    </main>
  );
}
