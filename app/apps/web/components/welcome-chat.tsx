"use client";

// The welcome tour's demos (proper-website): a chat that plays itself the way the app's chat looks. Files drop into the
// question box, the question types in, it is sent, the answer streams in word by word with its citations, and the cited
// source opens beside it. With reduced motion it shows the finished exchange, still. Every quoted law is verbatim from
// the corpus (the Constitution, Articles 12(1) and 13(1), as on the landing).
import { ArrowUp, FileText, MousePointer2, Paperclip } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/brand";

type Part = string | { cite: string; file?: boolean };
export type Script = {
  chat: string; // the chat's header: "New chat", or the case it is in
  files?: string[]; // dropped into the box before the question
  q: string;
  reading: string; // the work line while it reads ("Reading the Constitution…")
  read: string; // the same line once done ("Read 2 Articles · checked 2 citations")
  title?: string;
  answer: Part[];
  source?: React.ReactNode; // the cited text, opened beside the answer
};

const TYPE_MS = 50; // a character of the question
const WORD_MS = 200; // a word of the answer
const TICK = 40;

const lawChip =
  "ml-1 inline-flex items-center rounded-[5px] border border-law-border bg-law px-1.5 align-[1px] text-[12.5px] leading-5 font-medium whitespace-nowrap text-law-ink";
const fileChip =
  "ml-1 inline-flex items-center rounded-[5px] border bg-file px-1.5 align-[1px] text-[12.5px] leading-5 font-medium whitespace-nowrap text-file-ink";

/** The moments of one play, in ms from its start. */
function timeline(s: Script) {
  const filesAt = 800;
  const typeAt = filesAt + (s.files?.length ?? 0) * 800 + 500;
  const sendAt = typeAt + s.q.length * TYPE_MS + 900;
  const readAt = sendAt + 600;
  const answerAt = readAt + 1800;
  const words = s.answer.reduce((n, p) => n + (typeof p === "string" ? p.split(" ").length : 1), 0);
  const cursorAt = answerAt + (words + (s.title ? 6 : 0)) * WORD_MS + 1200; // a pointer moves to the first citation
  const clickAt = cursorAt + 1500; // and clicks it
  const sourceAt = clickAt + 400; // the cited text opens
  return { filesAt, typeAt, sendAt, readAt, answerAt, cursorAt, clickAt, sourceAt, end: sourceAt + 6000 };
}

/** How long one play lasts, held end included (the tour moves on after it). */
export const playMs = (s: Script) => timeline(s).end;

export function ChatDemo({ script: s, onDone }: { script: Script; onDone?: () => void }) {
  const still = useReducedMotion();
  const at = timeline(s);
  const [t, setT] = useState(still ? Number.POSITIVE_INFINITY : 0);
  const root = useRef<HTMLDivElement>(null);
  const chip = useRef<HTMLSpanElement>(null);
  const [aim, setAim] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => {
    if (still) return;
    const id = setInterval(() => setT((v) => (v >= at.end ? v : v + TICK)), TICK);
    return () => clearInterval(id);
  }, [still, at.end]);
  const ended = t >= at.end;
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the play ends
  useEffect(() => {
    if (ended && !still) onDone?.();
  }, [ended]);
  const aiming = t >= at.cursorAt && !still;
  useEffect(() => {
    if (!aiming || !root.current || !chip.current) return;
    const r = root.current.getBoundingClientRect();
    const c = chip.current.getBoundingClientRect();
    setAim({ x: c.left - r.left + c.width / 2, y: c.top - r.top + c.height / 2 });
  }, [aiming]);
  const clicked = t >= at.clickAt;
  let firstChip = true;

  const sent = t >= at.sendAt;
  const files = (s.files ?? []).filter((_, i) => t >= at.filesAt + i * 800);
  const typed = sent ? "" : s.q.slice(0, Math.max(0, Math.floor((t - at.typeAt) / TYPE_MS)));
  let budget = t < at.answerAt ? -1 : Math.floor((t - at.answerAt) / WORD_MS);
  const show = (n: number) => {
    const k = Math.max(0, Math.min(n, budget));
    budget -= n;
    return k;
  };
  const titleWords = s.title ? show(6) : 0;

  return (
    <div aria-hidden ref={root} className="relative">
      <div className="overflow-hidden rounded-2xl border border-input bg-background shadow-[0_40px_90px_-45px_rgb(22_20_15/0.6)]">
        <div className="flex items-center gap-2.5 border-b bg-card/60 px-4 py-2.5">
          <BrandMark className="size-[18px]" />
          <span className="truncate text-[13px] font-medium">{s.chat}</span>
        </div>
        <div className="flex min-h-[300px] flex-col justify-end gap-4 px-4 pt-5 sm:min-h-[320px] sm:px-6">
          {sent && (
            <motion.div
              initial={still ? false : { opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex max-w-[88%] flex-col items-end gap-1.5 self-end"
            >
              {s.files && (
                <div className="flex flex-wrap justify-end gap-1.5">
                  {s.files.map((f) => (
                    <span
                      key={f}
                      className="inline-flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs"
                    >
                      <FileText className="size-3 text-muted-foreground" />
                      {f}
                    </span>
                  ))}
                </div>
              )}
              <div className="rounded-[12px_12px_4px_12px] bg-ink px-4 py-3 text-[14.5px] leading-normal text-paper">
                {s.q}
              </div>
            </motion.div>
          )}
          {t >= at.readAt && (
            <div className="flex gap-3 pb-1">
              <BrandMark working={t < at.answerAt} />
              <div className="min-w-0 flex-1">
                <div className="label-mono text-[10px] text-muted-foreground">
                  {t < at.answerAt ? s.reading : s.read}
                </div>
                {s.title && titleWords > 0 && (
                  <div className="my-1.5 text-[18px] font-semibold tracking-[-0.02em]">
                    {s.title
                      .split(" ")
                      .slice(0, Math.ceil((s.title.split(" ").length * titleWords) / 6))
                      .join(" ")}
                  </div>
                )}
                <p className="text-[14.5px] leading-[1.65]">
                  {s.answer.map((p, i) => {
                    if (typeof p !== "string") {
                      if (!show(1)) return null;
                      const first = firstChip;
                      firstChip = false;
                      return (
                        // biome-ignore lint/suspicious/noArrayIndexKey: a fixed script
                        <motion.span key={i} initial={still ? false : { opacity: 0 }} animate={{ opacity: 1 }}>
                          <span
                            ref={first ? chip : undefined}
                            className={`${p.file ? fileChip : lawChip} transition-colors ${first && clicked ? "border-primary bg-primary! text-primary-foreground!" : ""}`}
                          >
                            {p.cite}
                          </span>
                        </motion.span>
                      );
                    }
                    const ws = p.split(" ");
                    const k = show(ws.length);
                    // biome-ignore lint/suspicious/noArrayIndexKey: a fixed script
                    // after a citation, a word (not a full stop) needs its space back
                    const lead = i > 0 && typeof s.answer[i - 1] !== "string" && !/^[.,;:]/.test(p) ? " " : "";
                    return k ? (
                      // biome-ignore lint/suspicious/noArrayIndexKey: a fixed script
                      <span key={i}>
                        {lead}
                        {ws.slice(0, k).join(" ")}{" "}
                      </span>
                    ) : null;
                  })}
                </p>
              </div>
            </div>
          )}
        </div>
        {/* the question box, as in the app */}
        <div className="p-3 sm:p-4">
          <div className="rounded-xl border border-input bg-card shadow-md">
            {files.length > 0 && !sent && (
              <div className="flex flex-wrap gap-1.5 px-3 pt-2.5">
                {files.map((f) => (
                  <motion.span
                    key={f}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 text-xs"
                  >
                    <FileText className="size-3 text-muted-foreground" />
                    {f}
                  </motion.span>
                ))}
              </div>
            )}
            <div className="min-h-12 px-4 pt-3 pb-1 text-[15px]">
              {typed ? (
                <>
                  {typed}
                  <span className="ml-px inline-block h-4 w-px translate-y-0.5 animate-pulse bg-foreground" />
                </>
              ) : (
                <span className="text-muted-foreground">
                  {s.files ? "Ask about this case…" : "Ask anything about Sri Lankan law…"}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 px-3 pb-2.5">
              <Paperclip className="size-4 text-muted-foreground" />
              <span
                className={`ml-auto flex size-8 items-center justify-center rounded-lg transition-colors ${typed ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
              >
                <ArrowUp className="size-4" />
              </span>
            </div>
          </div>
        </div>
      </div>
      {aim && (
        <motion.div
          className="pointer-events-none absolute top-0 left-0 z-10 text-foreground drop-shadow-[0_2px_4px_rgb(0_0_0/0.35)]"
          initial={{ x: aim.x + 160, y: aim.y + 140, opacity: 0 }}
          animate={{
            x: aim.x - 3,
            y: aim.y - 2,
            opacity: t >= at.sourceAt + 600 ? 0 : 1,
            scale: clicked && t < at.clickAt + 160 ? 0.85 : 1,
          }}
          transition={{ duration: 0.8, ease: [0.4, 0, 0.2, 1] }}
        >
          <MousePointer2 className="size-5 fill-background" />
        </motion.div>
      )}
      {s.source && t >= at.sourceAt && (
        <motion.div
          initial={still ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="relative -mt-4 ml-auto w-[90%] sm:-mt-24 sm:mr-[-28px] sm:w-[68%]"
        >
          {s.source}
        </motion.div>
      )}
    </div>
  );
}
