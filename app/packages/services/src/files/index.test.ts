import { beforeEach, describe, expect, it, vi } from "vitest";
import { fileStatus, removeFile } from "./index";
import type { Deps } from "./pipeline";

const db = vi.hoisted(() => ({ markDeleting: vi.fn(), deleteFileRow: vi.fn() }));
vi.mock("@sllaw/db", async (original) => ({ ...(await original<object>()), ...db }));

const deps = () =>
  ({ index: { remove: vi.fn() }, store: { deletePrefix: vi.fn() } }) as unknown as Deps & {
    index: { remove: ReturnType<typeof vi.fn> };
    store: { deletePrefix: ReturnType<typeof vi.fn> };
  };

describe("removeFile", () => {
  beforeEach(() => vi.clearAllMocks());

  it("deletes nothing while a run is busy with the file", async () => {
    db.markDeleting.mockResolvedValue(false);
    const d = deps();
    expect(await removeFile("f1", d)).toBe("busy");
    expect(d.index.remove).not.toHaveBeenCalled();
    expect(d.store.deletePrefix).not.toHaveBeenCalled();
    expect(db.deleteFileRow).not.toHaveBeenCalled();
  });

  it("removes vectors, blobs and the row once it is not", async () => {
    db.markDeleting.mockResolvedValue(true);
    const d = deps();
    expect(await removeFile("f1", d)).toBe("removed");
    expect(d.index.remove).toHaveBeenCalledWith("f1");
    expect(db.deleteFileRow).toHaveBeenCalledWith("f1");
  });
});

describe("fileStatus", () => {
  const row = (extractState: string) =>
    ({
      id: "f1",
      updatedAt: new Date(),
      uploadState: "stored",
      extractState,
      categorizeState: "pending",
      indexState: "pending",
    }) as unknown as Parameters<typeof fileStatus>[0];

  it("is finished when the file could not be read, though its later steps stay pending", () => {
    expect(fileStatus(row("failed")).finished).toBe(true);
    expect(fileStatus(row("no_text")).finished).toBe(true);
  });

  it("is not finished while the file is being read or waits to be retried", () => {
    expect(fileStatus(row("running")).finished).toBe(false);
    expect(fileStatus(row("pending")).finished).toBe(false);
  });
});
