import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/components/link";
import { lawName, textAs, titleCase } from "@/lib/law";
import { lawContents, lawSection, renderedLaws } from "@/lib/library";
import {
  fullTitle,
  keyOf,
  legislationLd,
  partName,
  sectionName,
  sectionsOf,
  slugOf,
  splitPath,
} from "@/lib/public-law";
import { Crumbs, JsonLd, lawCrumbs } from "../../parts";
import { SectionWork } from "./work";

// One section (public-law #99), laid out like a printed Act: number and marginal note in the margin, the text beside
// it. Rendered ahead of time (lib/library.ts): no session is read here, so the HTML is the same for everyone; a signed-in reader's browser fills in the work
// (./work.tsx).

export const dynamicParams = false;
// every section of the laws this build renders (lib/library.ts), 16 laws read at a time: one after another, the
// ~7,000 round trips to Neon took over 18 minutes (2026-12-01)
export async function generateStaticParams() {
  const laws = await renderedLaws();
  const out: { law: string; section: string }[] = [];
  for (let i = 0; i < laws.length; i += 16) {
    const docs = await Promise.all(laws.slice(i, i + 16).map((key) => lawContents(key)));
    docs.forEach((doc, j) => {
      for (const s of doc ? sectionsOf(doc.chunks) : []) out.push({ law: slugOf(laws[i + j]!), section: s.slug });
    });
  }
  return out;
}

type Params = { params: Promise<{ law: string; section: string }> };

async function load({ params }: Params) {
  const { law, section } = await params;
  const key = keyOf(decodeURIComponent(law));
  return key ? lawSection(key, decodeURIComponent(section)) : null;
}

const titleOf = (s: NonNullable<Awaited<ReturnType<typeof load>>>) => titleCase((s.title ?? lawName(s.key)).trim());

export async function generateMetadata(p: Params): Promise<Metadata> {
  const s = await load(p);
  if (!s) return {};
  const note = splitPath(s.head.path).note;
  return {
    title: `${sectionName(s.key, s.head)}, ${fullTitle(s.key, s.title)}`,
    description: `${sectionName(s.key, s.head)} of the ${titleOf(s)} (${lawName(s.key)})${note ? `: ${note}` : ""}. ${s.text.slice(0, 120).replace(/\s+/g, " ").trim()}…`,
    alternates: { canonical: `/library/${slugOf(s.key)}/${encodeURIComponent(s.head.slug)}` },
  };
}

export default async function SectionPage(p: Params) {
  const s = await load(p);
  if (!s) notFound();
  const { key, head, prev, next } = s;
  const title = titleOf(s);
  const { part, note } = splitPath(head.path);
  const law = `/library/${slugOf(key)}`;
  const crumbs: [string, string | null][] = [
    ...lawCrumbs(key, s.year),
    [title, law],
    ...(part ? ([[partName(part).split(",")[0] ?? part, null]] as [string, null][]) : []),
  ];
  const near = (x: typeof prev) =>
    x && `${sectionName(key, x)}${splitPath(x.path).note ? `, ${splitPath(x.path).note}` : ""}`;

  return (
    <main className={`mx-auto px-4 pt-8 pb-20 sm:px-6 max-w-[1080px]`}>
      <Crumbs items={crumbs} current={sectionName(key, head)} />
      <JsonLd data={legislationLd(key, s.title, s.year, { name: sectionName(key, head), slug: head.slug })} />

      <h1 className="mt-8 max-w-[760px] text-[28px] leading-[1.15] font-semibold tracking-[-0.02em] sm:text-[34px]">
        {sectionName(key, head)} of the {title}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {lawName(key)}, text {textAs(key)}
        {s.source && (
          <>
            {" · "}
            <a href={s.source.url} target="_blank" rel="noreferrer" className="underline hover:text-foreground">
              Official text on {s.source.site}
            </a>
          </>
        )}
      </p>

      <div className={`mt-10 grid gap-8 border-t pt-10 md:grid-cols-[220px_minmax(0,1fr)] md:gap-12`}>
        {/* the margin, as in the printed Act: the number, the marginal note, then what Hulft knows about it */}
        <aside className="md:sticky md:top-24 md:self-start">
          <p className="font-law text-[56px] leading-none font-semibold text-[#7d1d2c] dark:text-[#e6a9b3]">
            {head.label}
          </p>
          {note && <p className="mt-3 font-law text-[15px] leading-snug text-muted-foreground italic">{note}</p>}
          <SectionWork
            law={key}
            label={head.label}
            chunkId={head.id}
            counts={s.counts}
            here={`${law}/${encodeURIComponent(head.slug)}`}
          />
        </aside>

        <article className="max-w-[66ch] font-law text-[18px] leading-[1.7] whitespace-pre-wrap">{s.text}</article>
      </div>

      <nav aria-label="Sections" className="mt-14 grid gap-3 border-t pt-6 sm:grid-cols-2">
        {prev ? (
          <Link href={`${law}/${encodeURIComponent(prev.slug)}`} className="group rounded-lg p-3 hover:bg-accent">
            <span className="text-[13px] text-muted-foreground">Previous</span>
            <span className="mt-0.5 block font-medium group-hover:underline">{near(prev)}</span>
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link
            href={`${law}/${encodeURIComponent(next.slug)}`}
            className="group rounded-lg p-3 text-right hover:bg-accent"
          >
            <span className="text-[13px] text-muted-foreground">Next</span>
            <span className="mt-0.5 block font-medium group-hover:underline">{near(next)}</span>
          </Link>
        )}
      </nav>
    </main>
  );
}
