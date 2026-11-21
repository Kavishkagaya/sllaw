import { LEGAL_VERSION } from "@sllaw/api";
import { Eyebrow } from "@/components/public/site";

// The frame /terms and /privacy share (prod-infra d8): a title, the effective date (the version stored with each
// acceptance) and numbered sections in plain words.
const effective = new Date(`${LEGAL_VERSION}T00:00:00Z`).toLocaleDateString("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export const CONTACT = "privacy@hulft.app";

export function LegalPage({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow: string;
  title: string;
  intro: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto max-w-[760px] px-4 py-16 sm:px-6 sm:py-24">
      <Eyebrow>{eyebrow}</Eyebrow>
      <h1 className="mt-3 text-4xl font-semibold tracking-[-0.035em]">{title}</h1>
      <p className="mt-3 text-[14px] text-muted-foreground">
        Effective {effective} · version {LEGAL_VERSION}
      </p>
      <div className="mt-8 text-[16px] leading-relaxed">{intro}</div>
      <ol className="mt-10 space-y-10">{children}</ol>
    </main>
  );
}

export function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li id={`s${n}`} className="scroll-mt-24">
      <h2 className="text-xl font-semibold tracking-[-0.02em]">
        <span className="mr-2 text-muted-foreground tabular-nums">{n}.</span>
        {title}
      </h2>
      <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-foreground/90 [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5">
        {children}
      </div>
    </li>
  );
}

export function Mail() {
  return (
    <a href={`mailto:${CONTACT}`} className="underline underline-offset-2 hover:text-primary">
      {CONTACT}
    </a>
  );
}
