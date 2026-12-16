"use client";

import { ArrowUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

// A visitor's question box (guest-questions): the landing's floating input. Sending opens the public chat page,
// /ask?q=..., which answers one question without an account.
// hero: the landing's first-screen box, larger, with a primary border and glow so it reads as the way in
export function GuestAskForm({ placeholder = "Ask about Sri Lankan law…", compact = false, hero = false }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const send = (e: React.FormEvent) => {
    e.preventDefault();
    const text = q.trim();
    if (text) router.push(`/ask?q=${encodeURIComponent(text)}`);
  };
  return (
    <form
      onSubmit={send}
      className={`flex items-end gap-2 bg-card transition-shadow focus-within:ring-2 ${
        hero
          ? "rounded-2xl border-2 border-primary/60 py-2.5 pr-2.5 pl-4 shadow-[0_0_0_6px_color-mix(in_oklab,var(--primary)_14%,transparent),0_24px_60px_-24px_rgb(22_20_15/0.6)] focus-within:border-primary focus-within:ring-primary/20 sm:pl-5"
          : "rounded-xl border border-input py-2 pr-2 pl-3.5 shadow-[0_18px_50px_-20px_rgb(22_20_15/0.55)] focus-within:border-ring/50 focus-within:ring-ring/15 sm:pl-4"
      }`}
    >
      <textarea
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && send(e)}
        rows={1}
        maxLength={2000}
        placeholder={placeholder}
        aria-label={placeholder}
        className={`field-sizing-content max-h-40 min-h-9 flex-1 resize-none bg-transparent py-1.5 outline-none placeholder:text-muted-foreground ${hero ? "min-h-11 text-lg" : compact ? "text-[15px]" : "text-base"}`}
      />
      <button
        type="submit"
        aria-label="Ask"
        className={`flex shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 ${hero ? "size-11" : "size-9"}`}
      >
        <ArrowUp className={hero ? "size-5" : "size-4.5"} />
      </button>
    </form>
  );
}

/** The landing's floating input: shown once the hero's input has scrolled away, hidden again when the footer comes into view. */
export function FloatingAsk() {
  const [heroGone, setHeroGone] = useState(false); // the hero's own input out of view
  const [footer, setFooter] = useState(false);
  useEffect(() => {
    const hero = document.querySelector("[data-hero-ask]");
    const foot = document.querySelector("footer");
    const io = new IntersectionObserver((es) => {
      for (const e of es) {
        if (e.target === hero) setHeroGone(!e.isIntersecting);
        if (e.target === foot) setFooter(e.isIntersecting);
      }
    });
    if (hero) io.observe(hero);
    if (foot) io.observe(foot);
    return () => io.disconnect();
  }, []);
  // the hero's input is the first screen's (user, 2026-12-16: "I didn't see the chat box till scroll"); this one takes
  // over once it scrolls away, and gives way to the footer
  const shown = heroGone && !footer;
  return (
    <div
      aria-hidden={!shown}
      inert={!shown}
      className={`fixed inset-x-0 bottom-0 z-40 bg-linear-to-t from-background via-background/85 to-transparent px-3 pt-8 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition-[opacity,translate] duration-300 sm:pb-6 ${shown ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0"}`}
    >
      <div className="mx-auto max-w-[680px]">
        <GuestAskForm compact />
        <p className="mt-1.5 hidden text-center text-xs text-muted-foreground sm:block">
          No account needed. Answers cite the law.
        </p>
      </div>
    </div>
  );
}
