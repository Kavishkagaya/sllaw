// Turnstile's server check (contact form and guest questions): no secret or a failed check is never a human.
import { afterEach, describe, expect, it, vi } from "vitest";
import { human } from "./contact";

const answer = (body: unknown) => vi.fn(async () => new Response(JSON.stringify(body)));

describe("human", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("is false with no secret set, without asking Cloudflare", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    const f = answer({ success: true });
    vi.stubGlobal("fetch", f);
    expect(await human("t", null)).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });

  it("is Cloudflare's answer, sent with the secret, the token and the address", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "s");
    const f = answer({ success: false });
    vi.stubGlobal("fetch", f);
    expect(await human("t", "203.0.113.9")).toBe(false);
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).toEqual({
      secret: "s",
      response: "t",
      remoteip: "203.0.113.9",
    });
    vi.stubGlobal("fetch", answer({ success: true }));
    expect(await human("t", null)).toBe(true);
  });

  it("is false when Cloudflare's answer is not JSON", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "s");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("oops")),
    );
    expect(await human("t", null)).toBe(false);
  });
});
