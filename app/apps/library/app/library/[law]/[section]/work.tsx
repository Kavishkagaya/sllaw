"use client";

import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import Link from "@/components/link";
import { cta } from "@/components/public/site";
import { lawName, titleCase } from "@/lib/law";
import { useTRPC } from "@/trpc/client";

// The work on top of a section (public-law d3, d4). The static page carries only the counts; a signed-in reader's
// browser then asks for the amending laws and the judgments (corpus.sectionWork, signed in only), so they are never
// in the page's HTML (a brand-new account is retried while it is being set up). Signed out: placeholder rows,
// blurred, under a sign-up button that comes back here.

const FAKE = ["Amendment Act, No. 00 of 0000", "Amendment Act, No. 00 of 0000", "Placeholder v Placeholder"];
const heading = "text-[12px] font-medium tracking-wide text-muted-foreground uppercase";

export function SectionWork({
  law,
  label,
  chunkId,
  counts,
  here,
}: {
  law: string;
  label: string | null;
  chunkId: number;
  counts: { amended: number; cited: number };
  here: string;
}) {
  const { isLoaded, userId } = useAuth();
  const trpc = useTRPC();
  const nothing = !counts.amended && !counts.cited;
  const signedIn = isLoaded && !!userId;
  const work = useQuery(
    trpc.corpus.sectionWork.queryOptions({ key: law, label, chunkId }, { enabled: signedIn && !nothing, retry: 8 }),
  );

  return (
    <div className="mt-6 border-t pt-5 text-sm">
      <p className="font-medium">
        {counts.amended ? `Amended by ${counts.amended} ${counts.amended > 1 ? "laws" : "law"}` : "Never amended"}
      </p>
      <p className="font-medium">
        {counts.cited
          ? `Cited in ${counts.cited} ${counts.cited > 1 ? "judgments" : "judgment"}`
          : "No judgment cites it yet"}
      </p>
      {nothing ? null : signedIn ? (
        <div className="mt-4 space-y-4 text-[13px]">
          {work.isPending ? (
            <p className="text-muted-foreground">Loading…</p>
          ) : work.isError ? (
            <p className="text-muted-foreground">Could not load them. Reload the page to try again.</p>
          ) : (
            <>
              {work.data.changed.length > 0 && (
                <div>
                  <p className={heading}>Amended by</p>
                  <ol className="mt-1 space-y-1.5">
                    {work.data.changed.map((c) => (
                      <li key={c.by}>
                        <Link href={`/doc/${c.by}`} className="hover:underline">
                          {c.title ? titleCase(c.title.trim()) : lawName(c.by)}
                        </Link>
                        {c.date && <span className="block text-muted-foreground">{c.date}</span>}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              {work.data.cited.judgments.length > 0 && (
                <div>
                  <p className={heading}>Cited in</p>
                  <ol className="mt-1 space-y-1.5">
                    {work.data.cited.judgments.map((j) => (
                      <li key={j.docKey}>
                        <Link href={`/doc/${j.docKey}#c${j.chunkId}`} className="hover:underline">
                          {j.title}
                        </Link>
                      </li>
                    ))}
                    {work.data.cited.total > 50 && (
                      <li className="text-muted-foreground">and {work.data.cited.total - 50} more</li>
                    )}
                  </ol>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="relative mt-4">
          <div aria-hidden className="pointer-events-none space-y-2 text-[13px] blur-[4px] select-none">
            {FAKE.map((t, n) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed placeholder rows
              <p key={n}>{t}</p>
            ))}
          </div>
          <div className="absolute inset-0 flex items-center">
            <Link href={`/sign-up?redirect_url=${encodeURIComponent(here)}`} className={`${cta} w-full justify-center`}>
              Sign up to see which
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
