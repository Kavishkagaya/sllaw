// The public contact form (proper-website): a Turnstile check, then one email to the support inbox, Reply-To the sender.
// Nothing is stored. The email goes out through the app Worker's send_email binding (`EMAIL`, Cloudflare Email
// Service): on the Workers Free plan it sends only to verified destination addresses, so CONTACT_TO is one (a secret,
// never committed); the sender is on hulft.app, the onboarded sending domain. Outside a Worker there is no binding and
// sending fails with a plain error.

type Address = string | { email: string; name: string };
type EmailBinding = {
  send(m: { to: Address; from: Address; replyTo?: Address; subject: string; text: string }): Promise<{
    messageId: string;
  }>;
};

/** A Worker's bindings, from the global OpenNext keeps them in (as files/runner.ts reads FILES). */
const binding = () =>
  (globalThis as unknown as Record<symbol, { env?: { EMAIL?: EmailBinding } } | undefined>)[
    Symbol.for("__cloudflare-context__")
  ]?.env?.EMAIL;

export class ContactError extends Error {}

/** Turnstile's server-side check of the token the widget gave the browser (one use, five minutes); false when no secret
 *  is set. Also guest questions' (guest.ts). */
export async function human(token: string, ip: string | null) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return false;
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ secret, response: token, ...(ip ? { remoteip: ip } : {}) }),
  });
  const out = (await res.json().catch(() => null)) as { success?: boolean } | null;
  return !!out?.success;
}

export async function sendContact(
  m: { name: string; email: string; message: string; token: string },
  ip: string | null,
) {
  if (!(await human(m.token, ip))) throw new ContactError("We could not check you are not a robot. Please try again.");
  const email = binding();
  const to = process.env.CONTACT_TO;
  if (!email || !to) throw new ContactError("The form is not set up yet.");
  try {
    await email.send({
      to,
      from: { email: process.env.CONTACT_FROM || "noreply@hulft.app", name: "Hulft contact form" },
      replyTo: { email: m.email, name: m.name },
      subject: `Contact: ${m.name}`,
      text: `${m.message}\n\n— ${m.name} <${m.email}>`,
    });
  } catch (e) {
    console.error("contact: send failed", (e as { code?: string }).code ?? e);
    throw new ContactError("Your message could not be sent. Please try again in a minute.");
  }
}
