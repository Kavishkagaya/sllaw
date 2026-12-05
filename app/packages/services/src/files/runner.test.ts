import { afterEach, describe, expect, it, vi } from "vitest";
import { startRun } from "./runner";

const context = Symbol.for("__cloudflare-context__");
const g = globalThis as unknown as Record<symbol, unknown>;

describe("startRun", () => {
  afterEach(() => {
    delete g[context];
    vi.unstubAllGlobals();
  });

  it("starts the Worker's Workflow, the run id as its instance id", async () => {
    const create = vi.fn(async () => {});
    g[context] = { env: { FILES: { create } } };
    await startRun("run-1", "file-1");
    expect(create).toHaveBeenCalledWith({ id: "run-1", params: { fileId: "file-1" } });
  });

  it("refuses to run inside a Worker that has no Workflow binding", async () => {
    vi.stubGlobal("navigator", { userAgent: "Cloudflare-Workers" });
    await expect(startRun("run-1", "file-1")).rejects.toThrow("FILES");
  });
});
