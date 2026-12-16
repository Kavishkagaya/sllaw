// Guest questions (guest-questions, docs/APP.md): a visitor without an account asks one question from the public site and
// gets the main agent's cited answer, streamed and not stored. Every answer is metered to one shared Guest account, on
// the Guest plan (1 USD a month for all guests together, in plan_limits like Free), through the same checks and meter
// as any chat. Before any model call: Turnstile, one question per browser (the caller's cookie), 5 a day per address
// (a keyed hash, kept a day), and the Guest plan's spend.
import { streamChat } from "@sllaw/ai";
import { addGuestAsk, guestAccount, guestAsksSince } from "@sllaw/db";
import { lawContents } from "@sllaw/etl_db";
import { flushUsage, meter, withUsage } from "@sllaw/usage";
import { agentCtx } from "./agent";
import { human } from "./contact";
import { checkSpend, LimitReached } from "./limits";
import "./usage"; // metered usage goes to the database

export const GUEST_PER_ADDRESS = 5;

/** Why a guest's question is not answered: no human check, this browser asked already, this address asked 5 times
 *  today, or the month's guest allowance is spent. Each sends the visitor to sign up. */
export class GuestRefused extends Error {
  constructor(readonly reason: "robot" | "browser" | "address" | "allowance") {
    super(reason);
  }
}

/** A keyed hash of an address: the same address gives the same hash, and the hash alone does not give it back. */
export async function addressHash(ip: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(process.env.TURNSTILE_SECRET_KEY || "guest-questions"),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(ip));
  return btoa(String.fromCharCode(...new Uint8Array(sig)));
}

/** "Article 126 of the Constitution of …" for a law key and a section label the library page sent, or null when the
 *  law has no such section (the text is the corpus's, never the client's). */
export async function sectionContext(key: string, label: string) {
  const doc = await lawContents(key).catch(() => null);
  const head = doc?.chunks.find((c) => c.label === label.replace(/-\d+$/, ""));
  if (!doc || !head) return null;
  const word = /^(constitution|amendment)/.test(key) ? "Article" : "Section";
  return `${word} ${head.label} of ${doc.title ?? key}`;
}

export type GuestQuestion = {
  text: string;
  token: string;
  /** the library section it was asked from: its law key and section label */
  section?: { key: string; label: string } | null;
};

/** One guest question, answered. Throws GuestRefused before any model call when it may not be. */
export async function askAsGuest(
  q: GuestQuestion,
  who: { ip: string | null; askedBefore: boolean },
  waitUntil: (p: Promise<unknown>) => void,
  abortSignal: AbortSignal,
  now = new Date(),
) {
  if (!(await human(q.token, who.ip))) throw new GuestRefused("robot");
  if (who.askedBefore) throw new GuestRefused("browser");
  const hash = await addressHash(who.ip ?? "unknown");
  if ((await guestAsksSince(hash, new Date(now.getTime() - 86_400_000))) >= GUEST_PER_ADDRESS)
    throw new GuestRefused("address");
  const guest = await guestAccount();
  if (!guest) throw new GuestRefused("allowance");
  try {
    await checkSpend(guest.user, now);
  } catch (e) {
    if (e instanceof LimitReached) throw new GuestRefused("allowance");
    throw e;
  }
  await addGuestAsk(hash, now);
  const about = q.section ? await sectionContext(q.section.key, q.section.label) : null;
  const id = crypto.randomUUID();
  const message = {
    id,
    role: "user" as const,
    parts: [{ type: "text" as const, text: about ? `(Asked while reading ${about}.)\n\n${q.text}` : q.text }],
  };
  const scope = { workspaceId: guest.workspace.id, userId: guest.user.id, task: "chat", ref: "guest" };
  meter({ kind: "action", quantity: { messages: 1 }, idem: `guest.message:${id}` }, { ...scope, task: "chat.message" });
  const ctx = agentCtx({ workspaceId: guest.workspace.id, userId: guest.user.id });
  let done = () => {};
  waitUntil(new Promise<void>((r) => (done = r)));
  return withUsage(scope, () =>
    streamChat(ctx, [message], null, () => waitUntil(flushUsage().finally(done)), abortSignal),
  ).catch((e) => {
    done();
    throw e;
  });
}
