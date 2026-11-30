import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { lawName, textAs, titleCase } from "@/lib/law";
import { lawSection } from "@/lib/library";
import { keyOf, partName, sectionName, slugOf, splitPath } from "@/lib/public-law";
import { Crumbs, lawCrumbs } from "../../parts";
import { SectionWork } from "./work";

// One section (public-law #99), laid out like a printed Act: number and marginal note in the margin, the text beside
// it, the official print beside that when there is one. Built on its first visit and cached (lib/library.ts): no
// session is read here, so the HTML is the same for everyone; a signed-in reader's browser fills in the work
// (./work.tsx).

export const revalidate = 604800; // a week; the nightly publish refreshes a replaced law sooner
export const generateStaticParams = async () => [];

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
    title: `${sectionName(s.key, s.head)}, ${titleOf(s)}`,
    description: `${sectionName(s.key, s.head)} of the ${titleOf(s)} (${lawName(s.key)})${note ? `: ${note}` : ""}. ${s.text.slice(0, 120).replace(/\s+/g, " ").trim()}…`,
    alternates: { canonical: `/library/${slugOf(s.key)}/${encodeURIComponent(s.head.slug)}` },
  };
}

// the public copies of the official PDFs (Cloudflare, straight from R2; never through this app)
const FILES = process.env.NEXT_PUBLIC_LIBRARY_FILES_URL;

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
  const pdf = FILES && s.pdf ? `${FILES}/${s.pdf}` : null;
  const near = (x: typeof prev) =>
    x && `${sectionName(key, x)}${splitPath(x.path).note ? `, ${splitPath(x.path).note}` : ""}`;

  return (
    <main className={`mx-auto px-4 pt-8 pb-20 sm:px-6 ${pdf ? "max-w-[1440px]" : "max-w-[1080px]"}`}>
      <Crumbs items={crumbs} />

      <h1 className="mt-8 max-w-[760px] text-[28px] leading-[1.15] font-semibold tracking-[-0.02em] sm:text-[34px]">
        {sectionName(key, head)} of the {title}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {lawName(key)}, text {textAs(key)}
      </p>

      <div
        className={`mt-10 grid gap-8 border-t pt-10 md:grid-cols-[220px_minmax(0,1fr)] md:gap-12 ${pdf ? "xl:grid-cols-[200px_minmax(0,1fr)_minmax(0,560px)]" : ""}`}
      >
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

        {pdf && (
          <section
            aria-label="The official print"
            className="md:col-span-2 xl:col-span-1 xl:sticky xl:top-24 xl:self-start"
          >
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="text-[13px] font-medium tracking-wide text-muted-foreground uppercase">
                The official print
              </h2>
              <a href={pdf} target="_blank" rel="noreferrer" className="text-[13px] hover:underline">
                Open the PDF
              </a>
            </div>
            <iframe
              title={`${title}, the official print`}
              src={pdf}
              className="mt-3 h-[78vh] w-full rounded-lg border"
            />
          </section>
        )}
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
