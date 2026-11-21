import { describe, expect, it } from "vitest";
import { LEGAL_VERSION, legalAcceptance } from "./accounts";

describe("legalAcceptance", () => {
  it("stores Clerk's consent time with the version in force", () => {
    const ms = Date.UTC(2026, 10, 21, 9, 30);
    expect(legalAcceptance(ms)).toEqual({ legalAcceptedAt: new Date(ms), legalVersion: LEGAL_VERSION });
  });

  it("records no acceptance when the box was never ticked", () => {
    expect(legalAcceptance(null)).toEqual({ legalAcceptedAt: null, legalVersion: null });
    expect(legalAcceptance(undefined)).toEqual({ legalAcceptedAt: null, legalVersion: null });
  });
});
