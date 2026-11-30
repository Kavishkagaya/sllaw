// The Worker in front of files.hulft.app checks the signature this app makes: run the Worker itself against it.
import { afterEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error plain JS, deployed by hand (infra/files-worker/README.md)
import worker from "../../../../infra/files-worker/worker.js";
import { fileUrl } from "./files";

const KEY = "source/b75085a8b2b7a1e0ebec47d154a3c7ddad6891ab31b7b1ec9bb7bd9a09aedf5a.pdf";
const env = {
  FILES_SIGNING_SECRET: "test-secret",
  LAW: { get: vi.fn(async () => ({ body: "%PDF-1.4", httpEtag: '"e"', httpMetadata: {} })) },
};
const cache = new Map<string, Response>();
vi.stubGlobal("caches", {
  default: {
    match: async (r: Request) => cache.get(r.url)?.clone(),
    put: async (r: Request, res: Response) => void cache.set(r.url, res),
  },
});
const ctx = { waitUntil: (p: Promise<unknown>) => p };
const get = (url: string, method = "GET") => worker.fetch(new Request(url, { method }), env, ctx) as Promise<Response>;

describe("files.hulft.app", () => {
  afterEach(() => {
    cache.clear();
    env.LAW.get.mockClear();
  });
  vi.stubEnv("LIBRARY_FILES_URL", "https://files.hulft.app");
  vi.stubEnv("LIBRARY_FILES_SECRET", "test-secret");

  it("serves a file the app signed, from R2 once, then from the cache", async () => {
    const url = fileUrl(KEY)!;
    expect(url).toMatch(/^https:\/\/files\.hulft\.app\/source\/b75085[0-9a-f]+\.pdf\?s=[\w-]{43}$/);
    const r = await get(url);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/pdf");
    expect(await r.text()).toBe("%PDF-1.4");
    await get(url);
    expect(env.LAW.get).toHaveBeenCalledTimes(1);
  });

  it("refuses anything unsigned or signed for another file", async () => {
    const other = fileUrl("tree/act/11-1995.json")!.split("?")[1];
    for (const u of [
      `https://files.hulft.app/${KEY}`,
      `https://files.hulft.app/${KEY}?s=${"A".repeat(43)}`,
      `https://files.hulft.app/${KEY}?${other}`,
      `https://files.hulft.app/raw/x.json?s=abc`,
    ])
      expect((await get(u)).status).toBe(404);
    expect(env.LAW.get).not.toHaveBeenCalled();
    expect((await get(fileUrl(KEY)!, "POST")).status).toBe(405);
  });

  it("is off without its settings", () => {
    vi.stubEnv("LIBRARY_FILES_SECRET", "");
    expect(fileUrl(KEY)).toBeNull();
    vi.stubEnv("LIBRARY_FILES_SECRET", "test-secret");
  });
});
