import Link from "next/link";
import { notFound } from "next/navigation";
import { lawName, textAs, titleCase } from "@/lib/law";
import { contentsOf, keyOf, partName, sectionName, slugOf, splitPath } from "@/lib/public-law";
import { serverApi } from "@/trpc/server";
import { Head, lawCrumbs, shell } from "../parts";

// PREVIEW (public-law): a law's contents, Part by Part, each section a link to its page. No text is read here.
export default async function LawPage({ params }: { params: Promise<{ law: string }> }) {
  const key = keyOf(decodeURIComponent((await params).law));
  const doc = await (await serverApi()).corpus.contents({ key });
  if (!doc) notFound();
  const title = titleCase((doc.title ?? lawName(key)).trim());
  const groups = contentsOf(doc.chunks);
  return (
    <main className={shell}>
      <Head crumbs={lawCrumbs(key, doc.year)} title={title} sub={`${lawName(key)}, text ${textAs(key)}`} />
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
                    href={`/library/${slugOf(key)}/${encodeURIComponent(s.label ?? "")}`}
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
