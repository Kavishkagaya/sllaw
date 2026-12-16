// Guest questions (guest-questions): every refusal comes before any model call, in order, and an answered question
// is counted for its address (a hash, never the address).
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = { guestAccount: vi.fn(), guestAsksSince: vi.fn(), addGuestAsk: vi.fn() };
const streamChat = vi.fn();
const human = vi.fn();
const checkSpend = vi.fn();
vi.mock("@sllaw/db", () => db);
vi.mock("@sllaw/etl_db", () => ({ lawContents: vi.fn() }));
vi.mock("@sllaw/ai", () => ({ streamChat: (...a: unknown[]) => streamChat(...a) }));
vi.mock("@sllaw/usage", () => ({
  meter: vi.fn(),
  flushUsage: async () => {},
  withUsage: (_s: unknown, f: () => unknown) => f(),
}));
vi.mock("./usage", () => ({}));
vi.mock("./agent", () => ({ agentCtx: () => ({}) }));
vi.mock("./contact", () => ({ human: (...a: unknown[]) => human(...a) }));
vi.mock("./limits", async () => {
  const { LimitReached } = await import("./limits/rules");
  return { LimitReached, checkSpend: (...a: unknown[]) => checkSpend(...a) };
});

const guest = { user: { id: "u", isAdmin: false }, workspace: { id: "w" } };
const q = { text: "What is the time limit?", token: "t" };
const who = { ip: "203.0.113.9", askedBefore: false };
const run = async (over: Partial<typeof who> = {}) => {
  const { askAsGuest } = await import("./guest");
  return askAsGuest(q, { ...who, ...over }, () => {}, new AbortController().signal);
};
const reason = (p: Promise<unknown>) =>
  p.then(
    () => "answered",
    (e: Error) => e.message,
  );

describe("askAsGuest", () => {
  beforeEach(() => {
    for (const f of [...Object.values(db), streamChat, human, checkSpend]) f.mockReset();
    human.mockResolvedValue(true);
    db.guestAccount.mockResolvedValue(guest);
    db.guestAsksSince.mockResolvedValue(0);
    checkSpend.mockResolvedValue(undefined);
    streamChat.mockResolvedValue(new Response("ok"));
  });

  it("answers, and counts the question for the address's hash", async () => {
    expect(await reason(run())).toBe("answered");
    expect(streamChat).toHaveBeenCalledTimes(1);
    const hash = db.addGuestAsk.mock.calls[0]![0] as string;
    expect(hash).toMatch(/^[A-Za-z0-9+/=]{40,}$/);
    expect(hash).not.toContain("203.0.113.9");
  });

  it("refuses without a human check", async () => {
    human.mockResolvedValue(false);
    expect(await reason(run())).toBe("robot");
  });

  it("refuses a browser that asked before", async () => {
    expect(await reason(run({ askedBefore: true }))).toBe("browser");
  });

  it("refuses the 6th question from an address in a day", async () => {
    db.guestAsksSince.mockResolvedValue(5);
    expect(await reason(run())).toBe("address");
  });

  it("refuses when the month's guest allowance is spent", async () => {
    const { LimitReached } = await import("./limits/rules");
    checkSpend.mockRejectedValue(new LimitReached("spend_month", 1, 1, "Guest", null));
    expect(await reason(run())).toBe("allowance");
  });

  it("never calls the model or counts the address for a refused question", async () => {
    human.mockResolvedValue(false);
    await reason(run());
    await reason(run({ askedBefore: true }));
    expect(streamChat).not.toHaveBeenCalled();
    expect(db.addGuestAsk).not.toHaveBeenCalled();
  });
});
