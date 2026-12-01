import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { keyOf } from "../worker/index";
import { assetRefs, pagesOf } from "./publish";

describe("publish", () => {
  it("keeps every page and sitemap under the key the Worker reads", () => {
    const out = mkdtempSync(join(tmpdir(), "lib-"));
    mkdirSync(join(out, "library/act-46-1968/First%20Schedule"), { recursive: true });
    mkdirSync(join(out, "library/sitemap"), { recursive: true });
    for (const f of [
      "library.html",
      "404.html",
      "library/act-46-1968.html",
      "library/act-46-1968/First%20Schedule.html",
      "library/act-46-1968/First%20Schedule/__next.x.txt",
      "library/act-46-1968.txt",
      "library/sitemap/0.xml",
    ])
      writeFileSync(join(out, f), "x");
    const keys = [...pagesOf(out).keys()].sort();
    expect(keys).toEqual([
      "library.html",
      "library/404.html",
      "library/act-46-1968.html",
      "library/act-46-1968/First Schedule.html",
      "library/sitemap/0.xml",
    ]);
    for (const p of [
      "/library",
      "/library/act-46-1968",
      "/library/act-46-1968/First%20Schedule",
      "/library/sitemap/0.xml",
    ])
      expect(keys).toContain(keyOf(p));
  });
  it("finds the assets a page asks for", () => {
    const html =
      '<link href="/library/_next/static/chunks/a.css"/><script src="/library/_next/static/chunks/b.js"></script><a href="/library/acts">';
    expect(assetRefs(html)).toEqual(["/_next/static/chunks/a.css", "/_next/static/chunks/b.js"]);
    // the same file named again inside the page's inline JSON: escaped quotes, one entry
    expect(
      assetRefs(`${html}<script>self.__next_f.push([1,"[\\"/library/_next/static/chunks/b.js\\"]"])</script>`),
    ).toEqual(["/_next/static/chunks/a.css", "/_next/static/chunks/b.js"]);
  });
});
