import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/components/link";
import { lawName, textAs, titleCase } from "@/lib/law";
import { lawContents, renderedLaws } from "@/lib/library";
import {
  contentsOf,
  fullTitle,
  keyOf,
  legislationLd,
  partName,
  sectionName,
  slugOf,
  splitPath,
} from "@/lib/public-law";
import { Head, JsonLd, lawCrumbs, shell } from "../parts";

// A law's contents (public-law #99), Part by Part, each section a link to its page. No text is read here. Rendered
// ahead of time with the rest of the library (lib/library.ts).
export const dynamicParams = false;
export const generateStaticParams = async () => (await renderedLaws()).map((k) => ({ law: slugOf(k) }));

type Params = { params: Promise<{ law: string }> };
const load = async ({ params }: Params) => {
  const key = keyOf(decodeURIComponent((await params).law));
  return key ? lawContents(key) : null;
};

export async function generateMetadata(p: Params): Promise<Metadata> {
  const doc = await load(p);
  if (!doc) return {};
  const title = titleCase((doc.title ?? lawName(doc.key)).trim());
  return {
    title: fullTitle(doc.key, doc.title),
    description: `The ${title}, ${lawName(doc.key)}: its Parts and sections, each with its text.`,
  };
}

export default async function LawPage(p: Params) {
  const doc = await load(p);
  if (!doc) notFound();
  const key = doc.key;
  const title = titleCase((doc.title ?? lawName(key)).trim());
  const groups = contentsOf(doc.chunks);
  return (
    <main className={shell}>
      <Head crumbs={lawCrumbs(key, doc.year)} title={title} sub={`${lawName(key)}, text ${textAs(key)}`} />
      <JsonLd data={legislationLd(key, doc.title, doc.year)} />
      <div className="mt-10 space-y-10 border-t pt-8">
        {groups.map((g, n) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: groups are in a fixed order
          <section key={n} className="grid gap-3 md:grid-cols-[240px_minmax(0,1fr)] md:gap-12">
            <h2 className="font-law text-[16px] leading-snug text-muted-foreground italic">
              {g.part ? partName(g.part) : ""}
            </h2>
            <ol className="divide-y border-y">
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
    </main>
  );
}
