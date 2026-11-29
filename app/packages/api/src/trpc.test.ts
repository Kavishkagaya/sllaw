import { describe, expect, it, vi } from "vitest";

const account = vi.hoisted(() => ({ value: null as unknown }));
vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn() }));
vi.mock("@sllaw/services", () => ({
  accountOf: vi.fn(async () => account.value),
  FileBusy: class extends Error {},
  LimitReached: class extends Error {},
  OfficeError: class extends Error {},
}));

const { createCallerFactory, router, workspaceUser } = await import("./trpc");
const call = createCallerFactory(router({ ping: workspaceUser.query(() => "ok") }));
const ctx = { headers: new Headers(), clerk: { userId: "user_1", orgId: "org_1" } };
const user = { id: "u1", isAdmin: false };
const ws = { id: "w1", clerkId: "org_1", role: "admin" };

describe("workspaceUser", () => {
  it("waits for the account while the webhook has made neither the user nor a workspace", async () => {
    account.value = null;
    await expect(call(ctx).ping()).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    account.value = { user, workspaces: [], workspace: null };
    await expect(call(ctx).ping()).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });

  it("refuses a user with workspaces but none active", async () => {
    account.value = { user, workspaces: [ws], workspace: null };
    await expect(call(ctx).ping()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("passes once the workspace is there", async () => {
    account.value = { user, workspaces: [ws], workspace: ws };
    await expect(call(ctx).ping()).resolves.toBe("ok");
  });
});
