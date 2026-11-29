"use client";
// Just after sign-up Clerk's webhook may not have made the account (or its workspace) yet: the signed-in layout shows
// this full screen instead of the page and asks again every 2 s; once the account is there the same URL renders
// (signup-pending #97). The mark builds itself in a loop: columns rise, the pivot sets, the beam drops on and weighs.
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { MarkParts } from "@/components/brand";

export function AccountPending() {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), 2000);
    return () => clearInterval(t);
  }, [router]);
  return (
    <div className="dots fixed inset-0 z-50 flex flex-col items-center justify-center gap-8 bg-background px-6">
      <div className="relative grid place-items-center">
        <div aria-hidden className="mark-glow absolute size-48 rounded-full bg-primary/15 blur-3xl" />
        <svg viewBox="0 0 96 96" aria-hidden className="mark-build relative size-28 fill-current text-primary">
          <MarkParts />
        </svg>
      </div>
      <div className="text-center" role="status">
        <p className="text-xl font-semibold tracking-tight">Setting up your office…</p>
        <p className="mt-1.5 text-sm text-muted-foreground">This takes a few seconds.</p>
      </div>
    </div>
  );
}
