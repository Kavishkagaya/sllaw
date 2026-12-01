"use client";

import { useAuth } from "@clerk/nextjs";
import { usePathname } from "next/navigation";
import Link from "@/components/link";
import { cta } from "@/components/public/site";

// Asks a signed-out reader to create an account on every library page (public-law d10): a card at the side that stays
// in view on a wide screen, a bar stuck to the bottom of a phone's screen. Sticky (not fixed), so at the end of the
// page it sits under the text instead of covering it. Decided in the browser, so the static page is the same for all.

const signUp = (path: string) => `/sign-up?redirect_url=${encodeURIComponent(path)}`;

export function SignUpCard() {
  const { isLoaded, userId } = useAuth();
  const path = usePathname();
  if (!isLoaded || userId) return null;
  return (
    <aside className="hidden w-[260px] shrink-0 pt-8 pr-6 lg:block">
      <div className="sticky top-24 rounded-xl border bg-card p-5">
        <p className="text-[15px] leading-snug font-semibold">Research Sri Lankan law with Hulft</p>
        <ul className="mt-3 space-y-2 text-[13.5px] leading-snug text-muted-foreground">
          <li>See which laws amended each section, and when.</li>
          <li>Find the judgments that cite it.</li>
          <li>Ask a question and get an answer cited to the law.</li>
        </ul>
        <Link href={signUp(path)} className={`${cta} mt-4 w-full justify-center`}>
          Create a free account
        </Link>
      </div>
    </aside>
  );
}

export function SignUpBar() {
  const { isLoaded, userId } = useAuth();
  const path = usePathname();
  if (!isLoaded || userId) return null;
  return (
    <div className="sticky bottom-0 z-20 border-t bg-background/95 px-4 py-3 backdrop-blur lg:hidden">
      <div className="mx-auto flex max-w-[1080px] items-center gap-3">
        <p className="min-w-0 flex-1 text-[13px] leading-snug">
          <span className="font-semibold">Free Hulft account:</span> amendments and judgments for every section.
        </p>
        <Link href={signUp(path)} className={`${cta} shrink-0`}>
          Sign up free
        </Link>
      </div>
    </div>
  );
}
