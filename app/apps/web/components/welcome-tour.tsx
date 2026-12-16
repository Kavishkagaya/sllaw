"use client";

// The welcome tour (proper-website): right after sign-up, three slides that play what Hulft does, then the new-case box.
// Every step can be skipped; finishing or skipping marks the lawyer onboarded (users.onboarded_at) and sends them on: to
// the page they were going to, else Home, or into the case they just made. Each slide is a chat that plays itself
// (welcome-chat.tsx).
import { useMutation } from "@tanstack/react-query";
import { motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Brand } from "@/components/brand";
import { NewCase } from "@/components/new-case";
import { ChatDemo, playMs, type Script } from "@/components/welcome-chat";
import { useTRPC } from "@/trpc/client";

/** The cited text, opened beside the answer, as the app's source panel shows it. */
function Source({ head, title, text }: { head: string; title: string; text: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-input bg-card p-4 shadow-[0_24px_50px_-28px_rgb(22_20_15/0.55)]">
      <div className="label-mono text-[10px] text-primary">{head}</div>
      <div className="font-law text-[17px]">{title}</div>
      <p className="rounded bg-law-mark px-2.5 py-2 font-law text-[14px] leading-[1.6]">{text}</p>
    </div>
  );
}

const ASK: Script = {
  chat: "New chat",
  q: "My client was arrested at home and nobody told him why. Do we have a fundamental rights case?",
  reading: "Reading the Constitution…",
  read: "Read 2 Articles · checked 2 citations",
  title: "Very likely, under Article 13(1).",
  answer: [
    "A person arrested must be informed of the reason for the arrest",
    { cite: "Art. 13(1)" },
    ". An arrest without a reason given is open to challenge before the Supreme Court",
    { cite: "Art. 126" },
    ".",
  ],
  source: (
    <Source
      head="The Constitution · in force today"
      title="Article 13 · Freedom from arbitrary arrest"
      text={
        <>
          <b>13.</b> (1) No person shall be arrested except according to procedure established by law. Any person
          arrested shall be informed of the reason for his arrest.
        </>
      }
    />
  ),
};

const LAW: Script = {
  chat: "New chat",
  q: "What does Article 12(1) of the Constitution say today?",
  reading: "Reading the Constitution as it stands…",
  read: "Read 1 Article · in force today · checked 1 citation",
  answer: [
    "As it stands today, it guarantees equality before the law and the equal protection of the law",
    { cite: "Art. 12(1)" },
    ". The citation opens the text in force, what amended the Constitution and when, and the judgments that cite it.",
  ],
  source: (
    <Source
      head="The Constitution · Article 12 · in force today"
      title="Right to equality"
      text={
        <>
          <b>12.</b> (1) All persons are equal before the law and are entitled to the equal protection of the law.
        </>
      }
    />
  ),
};

const CASE: Script = {
  chat: "Perera Traders v. Silva · DC Colombo",
  files: ["Plaint.pdf", "Letter of demand.pdf", "Invoices.pdf"],
  q: "What is still missing before the next date?",
  reading: "Reading 3 files…",
  read: "Read 3 files · checked 3 citations",
  answer: [
    "The claim rests on four unpaid invoices",
    { cite: "Plaint, ¶ 4", file: true },
    "and the demand was made before action",
    { cite: "Letter of demand", file: true },
    ". Missing: proof the goods were delivered. None of the invoices is signed for",
    { cite: "Invoices, p. 2", file: true },
    ".",
  ],
  source: (
    <Source
      head="Plaint.pdf · page 3"
      title="Paragraph 4"
      text="The Defendant purchased goods from the Plaintiff on credit, as set out in the invoices marked P1 to P4, and has failed to pay the sum of Rs. 1,240,000 due on them."
    />
  ),
};

const SLIDES = [
  {
    eyebrow: "Ask",
    title: "Ask what you would ask a senior.",
    body: "Plain questions, in English, Sinhala or Tamil. Every answer cites the section it rests on, and one click opens the text.",
    script: ASK,
  },
  {
    eyebrow: "The law as it stands",
    title: "The version in force. Not the one in your old copy.",
    body: "Hulft follows every section through each amendment, so the text you cite is the text in force today, and you can see what changed and when.",
    script: LAW,
  },
  {
    eyebrow: "Your case",
    title: "Drop the papers. Ask about your case.",
    body: "Plaint, affidavits, letters: Hulft reads them and answers from your papers, citing the page, so you walk in knowing what is there and what is not.",
    script: CASE,
  },
] as const;

const STEPS = SLIDES.length + 1; // the slides, then the case

export function WelcomeTour({ next }: { next: string | null }) {
  const trpc = useTRPC();
  const router = useRouter();
  const done = useMutation(trpc.user.onboarded.mutationOptions());
  const [step, setStep] = useState(0);
  const slide = SLIDES[step];

  const skip = async () => {
    await done.mutateAsync();
    // The library is its own Worker, not a route of this app: a full page load, not the client router.
    if (next?.startsWith("/library")) window.location.replace(next);
    else router.replace(next ?? "/dashboard");
  };

  return (
    <div className="dots fixed inset-0 z-50 flex flex-col overflow-y-auto bg-background">
      <Story step={step} onPick={setStep} />
      <header className="flex items-center gap-3 px-4 py-2 sm:px-8 sm:py-4">
        <Brand />
        {step === 0 && <span className="text-[13px] text-muted-foreground max-sm:hidden">About a minute</span>}
        <button
          type="button"
          onClick={skip}
          disabled={done.isPending}
          className="ml-auto min-h-11 rounded-lg px-3 text-[13px] text-muted-foreground/70 hover:text-foreground"
        >
          {step < SLIDES.length ? "Skip" : "Skip for now"}
        </button>
      </header>

      <main className="mx-auto flex w-full max-w-[1100px] flex-1 flex-col justify-center px-4 pb-6 sm:px-8">
        {slide ? (
          <div key={step} className="grid items-center gap-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-14">
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
              <div className="label-mono text-[11px] text-primary">
                {step + 1} of {SLIDES.length} · {slide.eyebrow}
              </div>
              <h1 className="mt-3 text-3xl leading-[1.05] font-semibold tracking-[-0.035em] text-balance sm:text-[44px]">
                {slide.title}
              </h1>
              <p className="mt-4 max-w-[460px] text-[16px] leading-relaxed text-muted-foreground sm:text-[17px]">
                {slide.body}
              </p>
            </motion.div>
            <ChatDemo key={step} script={slide.script} onDone={() => setStep(step + 1)} />
          </div>
        ) : (
          <div className="mx-auto w-full max-w-2xl">
            <div className="label-mono text-[11px] text-primary">Your first case</div>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Let's set up your first case</h1>
            <p className="mt-2 mb-6 text-sm text-muted-foreground">
              Tell us about it in your own words, or drop its files. We read them, you check what we found, and the case
              opens with a first brief.
            </p>
            <NewCase onCreated={() => done.mutateAsync()} />
          </div>
        )}
      </main>

      {slide && (
        <footer className="flex items-center gap-3 px-4 pb-5 sm:px-8 sm:pb-8">
          {step > 0 && (
            <button
              type="button"
              onClick={() => setStep(step - 1)}
              className="min-h-11 rounded-lg border border-input bg-card px-4 text-sm hover:bg-accent"
            >
              Back
            </button>
          )}
          <button
            type="button"
            onClick={() => setStep(step + 1)}
            className="ml-auto min-h-11 rounded-lg bg-primary px-5 text-[15px] font-medium text-primary-foreground hover:bg-primary/90"
          >
            {step === SLIDES.length - 1 ? "Set up my first case →" : "Next →"}
          </button>
        </footer>
      )}
    </div>
  );
}

/** The steps as a story bar: the slide playing fills over its play, the next starts on its own (no click needed). */
function Story({ step, onPick }: { step: number; onPick: (i: number) => void }) {
  const still = useReducedMotion();
  return (
    <nav aria-label="Welcome steps" className="flex gap-1.5 px-4 pt-3 sm:px-8 sm:pt-4">
      {Array.from({ length: STEPS }, (_, i) => {
        const script = SLIDES[i]?.script;
        return (
          <button
            // biome-ignore lint/suspicious/noArrayIndexKey: a fixed row of steps
            key={i}
            type="button"
            aria-label={i < SLIDES.length ? `Step ${i + 1}` : "Your first case"}
            aria-current={i === step ? "step" : undefined}
            onClick={() => onPick(i)}
            className="h-1 flex-1 overflow-hidden rounded-full bg-border"
          >
            {i <= step && (
              <motion.span
                key={i === step ? `on-${step}` : "done"}
                className="block h-full rounded-full bg-primary"
                initial={i === step && script && !still ? { width: "0%" } : false}
                animate={{ width: "100%" }}
                transition={{ duration: script ? playMs(script) / 1000 : 0, ease: "linear" }}
              />
            )}
          </button>
        );
      })}
    </nav>
  );
}
