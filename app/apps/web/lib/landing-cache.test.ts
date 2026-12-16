import { describe, expect, it, vi } from "vitest";
import { cachedLanding, type EdgeCache, isLanding } from "./landing-cache";

function fakeCache() {
  const store = new Map<string, Response>();
  const cache: EdgeCache = {
    match: async (k) => store.get(k.url)?.clone(),
    put: async (k, r) => {
      store.set(k.url, r);
    },
  };
  return { cache, store };
}

const page = (init?: ResponseInit) =>
  new Response("<html>landing</html>", {
    status: 200,
    headers: { "content-type": "text/html", "cache-control": "private, no-cache, no-store" },
    ...init,
  });

describe("landing cache", () => {
  it("renders once, then serves the kept copy; the browser is told to ask again", async () => {
    const { cache, store } = fakeCache();
    const render = vi.fn(async () => page());
    const waits: Promise<unknown>[] = [];
    const first = await cachedLanding(new Request("https://hulft.app/"), (p) => waits.push(p), cache, render);
    await Promise.all(waits);
    const second = await cachedLanding(new Request("https://hulft.app/"), () => {}, cache, render);
    expect(render).toHaveBeenCalledTimes(1);
    expect(await second.text()).toBe("<html>landing</html>");
    expect(first.headers.get("cache-control")).toBe("public, max-age=0, must-revalidate");
    expect(second.headers.get("cache-control")).toBe("public, max-age=0, must-revalidate");
    expect(store.get("https://hulft.app/")?.headers.get("cache-control")).toBe("public, max-age=3600");
  });

  it("keeps one copy per host (staging apart from production)", async () => {
    const { cache, store } = fakeCache();
    const waits: Promise<unknown>[] = [];
    for (const u of ["https://hulft.app/", "https://staging.hulft.app/"])
      await cachedLanding(
        new Request(u),
        (p) => waits.push(p),
        cache,
        async () => page(),
      );
    await Promise.all(waits);
    expect([...store.keys()].sort()).toEqual(["https://hulft.app/", "https://staging.hulft.app/"]);
  });

  it("never keeps a page that sets a cookie, a redirect, an error or anything but HTML", async () => {
    for (const res of [
      page({ headers: { "content-type": "text/html", "set-cookie": "__session=x" } }),
      new Response(null, { status: 307, headers: { location: "/sign-in" } }),
      new Response("oops", { status: 500 }),
      new Response("0:[]", { headers: { "content-type": "text/x-component" } }),
    ]) {
      const { cache, store } = fakeCache();
      const out = await cachedLanding(
        new Request("https://hulft.app/"),
        () => {},
        cache,
        async () => res,
      );
      expect(out.status).toBe(res.status);
      expect(store.size).toBe(0);
    }
  });

  it("leaves every other request alone", async () => {
    expect(isLanding(new Request("https://hulft.app/"))).toBe(true);
    for (const r of [
      new Request("https://hulft.app/pricing"),
      new Request("https://hulft.app/?utm_source=x"),
      new Request("https://hulft.app/", { method: "POST" }),
      new Request("https://hulft.app/", { headers: { rsc: "1" } }),
    ])
      expect(isLanding(r)).toBe(false);
  });
});
