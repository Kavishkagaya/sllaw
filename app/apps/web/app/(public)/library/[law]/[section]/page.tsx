import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cta } from "@/components/public/site";
import { lawName, textAs, titleCase } from "@/lib/law";
import { keyOf, partName, sectionName, sectionsOf, slugOf, splitPath } from "@/lib/public-law";
import { serverApi } from "@/trpc/server";
import { Crumbs, lawCrumbs } from "../../parts";

// PREVIEW (public-law, uncommitted): one section, laid out like a printed Act: number and marginal note in the
// margin, the text beside it. Signed out: real counts over placeholder rows (nothing real is sent). Signed in: the
// real amending laws and judgments.

const FAKE = ["Amendment Act, No. 00 of 0000", "Amendment Act, No. 00 of 0000", "Placeholder v Placeholder"];

export default async function SectionPage({ params }: { params: Promise<{ law: string; section: string }> }) {
  const { law, section } = await params;
  const key = keyOf(decodeURIComponent(law));
  const label = decodeURIComponent(section);
  const api = await serverApi();
  const doc = await api.corpus.doc({ key });
  if (!doc) notFound();
  const i = doc.chunks.findIndex((c) => c.label === label && !c.path?.endsWith("(cont.)"));
  if (i < 0) notFound();
  const head = doc.chunks[i]!;
  // every piece of the section: the chunks after the head whose path names the same section ("(cont.)" or not),
  // joined into one text; a piece that stops mid-sentence runs on with a space, otherwise a paragraph break
  const base = (p: string | null) => (p ?? "").replace(/\s*\(cont\.\)\s*$/, "");
  const parts = [head];
  for (const c of doc.chunks.slice(i + 1)) {
    if (c.label && !c.path?.endsWith("(cont.)")) break;
    if (base(c.path) !== base(head.path)) break;
    parts.push(c);
  }
  const text = parts.reduce(
    (t, c) => (t ? (/[.:;—-]\s*$/.test(t) ? `${t}\n\n${c.text.trim()}` : `${t} ${c.text.trim()}`) : c.text.trim()),
    "",
  );
  const secs = sectionsOf(doc.chunks);
  const at = secs.findIndex((s) => s.id === head.id);
  const [prev, next] = [secs[at - 1], secs[at + 1]];
  const [counts, { userId }] = await Promise.all([api.corpus.counts({ chunkId: head.id }), auth()]);
  const real = userId
    ? await Promise.all([api.corpus.chunk({ chunkId: head.id }), api.corpus.citedBy({ chunkId: head.id, limit: 10 })])
    : null;
  const title = titleCase((doc.title ?? lawName(key)).trim());
  const { part, note } = splitPath(head.path);
  const here = `/library/${slugOf(key)}`;
  const crumbs: [string, string | null][] = [
    ...lawCrumbs(key, doc.year),
    [title, here],
    ...(part ? ([[partName(part).split(",")[0] ?? part, null]] as [string, null][]) : []),
  ];
  const nothing = !counts.amended && !counts.cited;

  return (
    <main className="mx-auto max-w-[1080px] px-4 pt-8 pb-20 sm:px-6">
      <Crumbs items={crumbs} />

      <h1 className="mt-8 max-w-[760px] text-[28px] leading-[1.15] font-semibold tracking-[-0.02em] sm:text-[34px]">
        {sectionName(key, head)} of the {title}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {lawName(key)}, text {textAs(key)}
      </p>

      <div className="mt-10 grid gap-8 border-t pt-10 md:grid-cols-[220px_minmax(0,1fr)] md:gap-12">
        {/* the margin, as in the printed Act: the number, the marginal note, then what Hulft knows about it */}
        <aside className="md:sticky md:top-24 md:self-start">
          <p className="font-law text-[56px] leading-none font-semibold text-[#7d1d2c] dark:text-[#e6a9b3]">
            {head.label}
          </p>
          {note && <p className="mt-3 font-law text-[15px] leading-snug text-muted-foreground italic">{note}</p>}
          <div className="mt-6 border-t pt-5 text-sm">
            <p className="font-medium">
              {counts.amended ? `Amended by ${counts.amended} ${counts.amended > 1 ? "laws" : "law"}` : "Never amended"}
            </p>
            <p className="font-medium">
              {counts.cited
                ? `Cited in ${counts.cited} ${counts.cited > 1 ? "judgments" : "judgment"}`
                : "No judgment cites it yet"}
            </p>
            {real ? (
              <div className="mt-4 space-y-3 text-[13px]">
                {real[0]?.changed.map((c) => (
                  <p key={c.by}>
                    {lawName(c.by)}
                    <span className="block text-muted-foreground">{c.date}</span>
                  </p>
                ))}
                {real[1].judgments.map((j) => (
                  <Link key={j.docKey} href={`/doc/${j.docKey}#c${j.chunkId}`} className="block hover:underline">
                    {j.title}
                  </Link>
                ))}
              </div>
            ) : nothing ? null : (
              <div className="relative mt-4">
                <div aria-hidden className="pointer-events-none space-y-2 text-[13px] blur-[4px] select-none">
                  {FAKE.map((t, n) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: fixed placeholder rows
                    <p key={n}>{t}</p>
                  ))}
                </div>
                <div className="absolute inset-0 flex items-center">
                  <Link href={`/sign-up?redirect_url=${here}/${label}`} className={`${cta} w-full justify-center`}>
                    Sign up to see which
                  </Link>
                </div>
              </div>
            )}
          </div>
        </aside>

        <article className="max-w-[66ch] font-law text-[18px] leading-[1.7] whitespace-pre-wrap">{text}</article>
      </div>

      <nav aria-label="Sections" className="mt-14 grid gap-3 border-t pt-6 sm:grid-cols-2">
        {prev ? (
          <Link href={`${here}/${prev.label}`} className="group rounded-lg p-3 hover:bg-accent">
            <span className="text-[13px] text-muted-foreground">Previous</span>
            <span className="mt-0.5 block font-medium group-hover:underline">
              {sectionName(key, prev)}
              {splitPath(prev.path).note ? `, ${splitPath(prev.path).note}` : ""}
            </span>
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link href={`${here}/${next.label}`} className="group rounded-lg p-3 text-right hover:bg-accent">
            <span className="text-[13px] text-muted-foreground">Next</span>
            <span className="mt-0.5 block font-medium group-hover:underline">
              {sectionName(key, next)}
              {splitPath(next.path).note ? `, ${splitPath(next.path).note}` : ""}
            </span>
          </Link>
        )}
      </nav>
    </main>
  );
}
