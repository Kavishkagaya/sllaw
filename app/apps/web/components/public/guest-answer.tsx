"use client";

import { useChat } from "@ai-sdk/react";
import type { ChatMessage } from "@sllaw/api";
import { DefaultChatTransport } from "ai";
import Link from "next/link";
import Script from "next/script";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BrandMark } from "@/components/brand";
import { Answer, CiteInfo, components, sourcesOf } from "@/components/chat/chat";
import { sourceKind } from "@/components/chat/source-icon";
import { SITE_KEY } from "@/components/public/contact-form";
import { GuestAskForm } from "@/components/public/guest-ask";
import { cta } from "@/components/public/site";
import { slugOf } from "@/lib/public-law";
import type { Cite } from "@/stores/chat-store";

// The public chat page's body (guest-questions): a visitor's one question, sent to /api/guest once Turnstile has a
// token, and the answer streamed in the app's own answer view. A cited law section opens its library page; a judgment
// or a regulation asks for sign-up. A refused question (this browser asked already, its address has asked 5 times
// today, the month's guest allowance is spent) goes to sign-up with the question, asked as the first chat after it.

/** Sign-up, then a new chat that asks `q` (chats page's ?ask=; through setting-up and the welcome tour, which keep it). */
export const signUpWith = (q: string) =>
  `/sign-up?redirect_url=${encodeURIComponent(`/chats?ask=${encodeURIComponent(q)}`)}`;

export function GuestAnswer({ question, section }: { question: string; section?: string }) {
  const [refused, setRefused] = useState(false);
  const [askJudgment, setAskJudgment] = useState(false);
  const token = useRef("");
  const sent = useRef(false);
  const [ready, setReady] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [since, setSince] = useState<number>();
  const { messages, status, error, sendMessage } = useChat<ChatMessage>({
    transport: new DefaultChatTransport({
      api: "/api/guest",
      prepareSendMessagesRequest: ({ messages }) => ({
        body: {
          token: token.current,
          section: section ?? null,
          messages: messages.slice(-1).map((m) => ({ role: "user", parts: m.parts })),
        },
      }),
      fetch: async (input, init) => {
        const res = await fetch(input, init);
        if (res.status === 429) setRefused(true);
        return res;
      },
    }),
  });

  // Turnstile first; its token sends the question, once
  useEffect(() => {
    if (!ready || !box.current || !window.turnstile || !question || sent.current) return;
    window.turnstile.render(box.current, {
      sitekey: SITE_KEY,
      callback: (t) => {
        token.current = t;
        if (sent.current) return;
        sent.current = true;
        setSince(Date.now());
        void sendMessage({ text: question });
      },
      "expired-callback": () => {},
    });
  }, [ready, question, sendMessage]);

  useEffect(() => {
    if (refused) location.assign(signUpWith(question));
  }, [refused, question]);

  const { loaded, cites, known, kinds } = useMemo(() => sourcesOf(messages), [messages]);
  const numbers = useMemo(() => new Map(cites.map((c, i) => [c.key, i + 1])), [cites]);
  // a law section opens its public page (served beside the app on the same host); anything else asks for an account
  const show = useCallback(
    (c: Cite) => {
      const k = c.kind === "law" ? known.get(c.chunkId) : undefined;
      if (k?.docKey && k.label && sourceKind(k.docKey) === "law")
        location.assign(`/library/${slugOf(k.docKey)}/${encodeURIComponent(k.label)}`);
      else setAskJudgment(true);
    },
    [known],
  );
  const cite = useMemo(() => ({ chatId: "guest", loaded, numbers, kinds, show }), [loaded, numbers, kinds, show]);
  const answer = messages.find((m) => m.role === "assistant");
  const live = status === "submitted" || status === "streaming";

  if (!question)
    return (
      <main className="mx-auto max-w-[760px] px-4 py-14">
        <h1 className="mb-6 text-3xl font-semibold tracking-[-0.03em]">Ask a question about Sri Lankan law.</h1>
        <GuestAskForm hero />
      </main>
    );
  const about = section?.match(/^([\w-]+)\/(.+)$/);
  return (
    <main className="mx-auto flex min-h-[70svh] max-w-[760px] flex-col gap-5 px-4 py-10 sm:py-14">
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        onReady={() => setReady(true)}
      />
      {about && (
        <p className="label-mono text-[11px] text-muted-foreground">
          About {/^(constitution|amendment)/.test(about[1]!) ? "Article" : "Section"} {decodeURIComponent(about[2]!)}
        </p>
      )}
      <div className="max-w-[85%] self-end rounded-[12px_12px_4px_12px] bg-[#16140f] px-4 py-3 text-[15px] leading-normal whitespace-pre-wrap text-[#f3f1ec] dark:bg-[#2a2620]">
        {question}
      </div>
      <div ref={box} className="self-end empty:hidden" />
      <CiteInfo.Provider value={cite}>
        {answer ? (
          <Answer
            parts={answer.parts}
            live={live}
            components={components}
            loaded={loaded}
            onOpen={(t) => show(t.kind === "law" ? { ...t, key: `s:${t.chunkId}` } : (t as never))}
            since={since}
          />
        ) : (
          !error && (
            <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
              <BrandMark className="size-5 animate-pulse" />
              {refused ? "Taking you to sign up…" : "Reading the law…"}
            </div>
          )
        )}
      </CiteInfo.Provider>
      {askJudgment && (
        <p className="rounded-lg border bg-muted px-4 py-3 text-sm">
          Sign up free to read the judgments and regulations an answer cites.{" "}
          <Link href={signUpWith(question)} className="font-medium text-primary">
            Sign up
          </Link>
        </p>
      )}
      {error && !refused && (
        <p className="rounded-lg border bg-muted px-4 py-3 text-sm">
          Hulft could not answer just now. Sign up free and ask again in your own chat.
        </p>
      )}
      {(status === "ready" && answer) || (error && !refused) ? (
        <div className="mt-2 rounded-2xl border bg-card p-5 sm:p-6">
          <p className="text-lg font-semibold tracking-[-0.02em]">Sign up free to ask a follow-up.</p>
          <p className="mt-1 text-[15px] text-muted-foreground">
            Keep asking, open the judgments behind every answer, and keep your matters in one place.
          </p>
          <Link href="/sign-up?redirect_url=%2Fchats" className={`${cta} mt-4`}>
            Sign up free
          </Link>
        </div>
      ) : null}
    </main>
  );
}
