"use client";

// The contact form (proper-website): name, email, message and Cloudflare Turnstile; sent by the `contact` mutation as
// one email to the support inbox. A failure says so plainly and keeps what was typed.
import { useMutation } from "@tanstack/react-query";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { cta } from "@/components/public/site";
import { useTRPC } from "@/trpc/client";

type Turnstile = {
  render(
    el: HTMLElement,
    o: { sitekey: string; callback: (t: string) => void; "expired-callback": () => void },
  ): string;
  reset(id?: string): void;
};
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

// The widget's site key is public (Turnstile "Hulft contact form": hulft.app, staging.hulft.app); dev sets a test key.
export const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "0x4AAAAAAGyGvNrolzPRQBHp";
const field =
  "w-full rounded-lg border border-input bg-background px-3.5 py-2.5 text-[15px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30";

export function ContactForm() {
  const trpc = useTRPC();
  const send = useMutation(trpc.contact.mutationOptions());
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState("");
  const [form, setForm] = useState({ name: "", email: "", message: "" });

  useEffect(() => {
    if (!ready || !box.current || widget.current || !window.turnstile) return;
    widget.current = window.turnstile.render(box.current, {
      sitekey: SITE_KEY,
      callback: setToken,
      "expired-callback": () => setToken(""),
    });
  }, [ready]);

  if (send.isSuccess)
    return (
      <div role="status" className="rounded-2xl border bg-card px-6 py-8">
        <p className="text-xl font-semibold tracking-tight">Thank you, {form.name.split(" ")[0]}.</p>
        <p className="mt-2 text-muted-foreground">Your message is with us. We will write back to {form.email}.</p>
      </div>
    );

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [k]: e.target.value });

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        send.mutate(
          { ...form, token },
          {
            onError: () => {
              setToken(""); // a token is good once
              window.turnstile?.reset(widget.current ?? undefined);
            },
          },
        );
      }}
    >
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        onReady={() => setReady(true)}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Your name
          <input
            required
            maxLength={100}
            autoComplete="name"
            value={form.name}
            onChange={set("name")}
            className={field}
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Your email
          <input
            required
            type="email"
            maxLength={254}
            autoComplete="email"
            value={form.email}
            onChange={set("email")}
            className={field}
          />
        </label>
      </div>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Message
        <textarea
          required
          maxLength={5000}
          rows={6}
          value={form.message}
          onChange={set("message")}
          className={`${field} resize-y`}
        />
      </label>
      <div ref={box} className="min-h-[65px]" />
      {send.error && (
        <p role="alert" className="text-sm text-destructive">
          {send.error.message}
        </p>
      )}
      <button type="submit" disabled={!token || send.isPending} className={`${cta} self-start disabled:opacity-60`}>
        {send.isPending ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}
