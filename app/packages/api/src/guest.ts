import { askAsGuest, GuestRefused } from "@sllaw/services";
import { z } from "zod";

// POST /api/guest (guest-questions): one question from a visitor without an account, streamed like /api/chat. The
// browser sends the question as useChat does, with the Turnstile token and, from a library page, the page's path.
// A refused question answers 429 with its reason ({ reason }), and the page sends the visitor to sign up.
export const GUEST_COOKIE = "hulft_asked";

const body = z.object({
  token: z.string().max(4096),
  section: z.string().max(300).nullish(), // a library page's path below /library/: "constitution-21/126"
  messages: z
    .array(
      z.object({
        role: z.literal("user"),
        parts: z.array(z.object({ type: z.literal("text"), text: z.string().min(1).max(2000) })).length(1),
      }),
    )
    .length(1),
});

const refused = (reason: string) =>
  new Response(JSON.stringify({ reason }), { status: 429, headers: { "content-type": "application/json" } });

/** keyOf: a library law slug's corpus key (apps/web's lib/public-law), null for anything else. */
export async function guestRoute(
  req: Request,
  waitUntil: (p: Promise<unknown>) => void,
  keyOf: (slug: string) => string | null,
) {
  const input = body.safeParse(await req.json().catch(() => null));
  if (!input.success) return new Response("bad request", { status: 400 });
  const [law, label] = (input.data.section ?? "").split("/");
  const key = law ? keyOf(law) : null;
  const cookies = req.headers.get("cookie") ?? "";
  try {
    const res = await askAsGuest(
      {
        text: input.data.messages[0]!.parts[0]!.text,
        token: input.data.token,
        section: key && label ? { key, label: decodeURIComponent(label) } : null,
      },
      {
        ip: req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
        askedBefore: new RegExp(`(^|;\\s*)${GUEST_COOKIE}=`).test(cookies),
      },
      waitUntil,
      req.signal,
    );
    // this browser has had its question (a year; the address cap and Turnstile stand behind a cleared cookie)
    res.headers.append(
      "set-cookie",
      `${GUEST_COOKIE}=1; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${new URL(req.url).protocol === "https:" ? "; Secure" : ""}`,
    );
    return res;
  } catch (e) {
    if (e instanceof GuestRefused) return refused(e.reason);
    throw e;
  }
}
