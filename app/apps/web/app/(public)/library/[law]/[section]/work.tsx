"use client";

import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { cta } from "@/components/public/site";
import { lawName } from "@/lib/law";
import { useTRPC } from "@/trpc/client";

// The work on top of a section (public-law d3, d4). The cached page carries only the counts; a signed-in reader's
// browser then asks for the amending laws and the judgments (signed-in procedures), so they are never in the page's
// HTML (a brand-new account is retried while it is being set up). Signed out: placeholder rows, blurred, under a sign-up button that comes back here.

const FAKE = ["Amendment Act, No. 00 of 0000", "Amendment Act, No. 00 of 0000", "Placeholder v Placeholder"];

export function SectionWork({
  chunkId,
  counts,
  here,
}: {
  chunkId: number;
  counts: { amended: number; cited: number };
  here: string;
}) {
  const { isLoaded, userId } = useAuth();
  const trpc = useTRPC();
  const signedIn = isLoaded && !!userId;
  const chunk = useQuery(
    trpc.corpus.chunk.queryOptions({ chunkId }, { enabled: signedIn && counts.amended > 0, retry: 8 }),
  );
  const cited = useQuery(
    trpc.corpus.citedBy.queryOptions({ chunkId, limit: 50 }, { enabled: signedIn && counts.cited > 0, retry: 8 }),
  );
  const nothing = !counts.amended && !counts.cited;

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
          {counts.amended > 0 && (
            <div>
              <p className="text-[12px] font-medium tracking-wide text-muted-foreground uppercase">Amended by</p>
              {chunk.isPending ? (
                <p className="mt-1 text-muted-foreground">Loading…</p>
              ) : chunk.isError ? (
                <p className="mt-1 text-muted-foreground">Could not load them. Reload the page to try again.</p>
              ) : (
                <ol className="mt-1 space-y-1.5">
                  {chunk.data?.changed.map((c) => (
                    <li key={c.by}>
                      <Link href={`/doc/${c.by}`} className="hover:underline">
                        {lawName(c.by)}
                      </Link>
                      {c.date && <span className="block text-muted-foreground">{c.date}</span>}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
          {counts.cited > 0 && (
            <div>
              <p className="text-[12px] font-medium tracking-wide text-muted-foreground uppercase">Cited in</p>
              {cited.isPending ? (
                <p className="mt-1 text-muted-foreground">Loading…</p>
              ) : cited.isError ? (
                <p className="mt-1 text-muted-foreground">Could not load them. Reload the page to try again.</p>
              ) : (
                <ol className="mt-1 space-y-1.5">
                  {cited.data?.judgments.map((j) => (
                    <li key={j.docKey}>
                      <Link href={`/doc/${j.docKey}#c${j.chunkId}`} className="hover:underline">
                        {j.title}
                      </Link>
                    </li>
                  ))}
                  {(cited.data?.total ?? 0) > 50 && (
                    <li className="text-muted-foreground">and {(cited.data?.total ?? 0) - 50} more</li>
                  )}
                </ol>
              )}
            </div>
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
