"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "@/components/link";
import { cta } from "@/components/public/site";

/** The header's right end: "Open Hulft" when signed in, else Sign in and Start free (read in the browser). */
export function HeaderAuth() {
  return useAuth().userId ? (
    <Link href="/dashboard" className={cta}>
      Open Hulft
    </Link>
  ) : (
    <>
      <Link href="/sign-in" className="flex min-h-11 items-center px-3 text-[14.5px] hover:text-primary max-sm:hidden">
        Sign in
      </Link>
      <Link href="/sign-up" className={cta}>
        Start free
      </Link>
    </>
  );
}
