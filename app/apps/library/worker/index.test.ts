import { describe, expect, it } from "vitest";
import { askBar, barConditions, barEtag, keyOf } from "./index";

describe("keyOf", () => {
  it("maps a page to its object", () => {
    expect(keyOf("/library")).toBe("library.html");
    expect(keyOf("/library/act-11-1995")).toBe("library/act-11-1995.html");
    expect(keyOf("/library/act-11-1995/32")).toBe("library/act-11-1995/32.html");
    expect(keyOf("/library/acts/1995")).toBe("library/acts/1995.html");
  });
  it("decodes the path as the upload does", () => {
    expect(keyOf("/library/act-46-1968/First%20Schedule")).toBe("library/act-46-1968/First Schedule.html");
  });
  it("keeps sitemaps as they are", () => {
    expect(keyOf("/library/sitemap/0.xml")).toBe("library/sitemap/0.xml");
  });
  it("refuses what no page could be", () => {
    for (const p of [
      "/librarything",
      "/library/../x",
      "/library/a//b",
      "/library/%E0%A4%A",
      "/library/a%2F..%2Fb",
      "/x",
    ])
      expect(keyOf(p)).toBeNull();
  });
});

describe("askBar", () => {
  it("is a form to /ask with the section's path, on a section page", () => {
    const bar = askBar("/library/constitution-21/126")!;
    expect(bar).toContain('action="/ask"');
    expect(bar).toContain('name="section" value="constitution-21/126"');
    expect(bar).toContain("Ask about Article 126…");
    expect(askBar("/library/act-11-1995/32")).toContain("Ask about Section 32…");
    expect(askBar("/library/act-46-1968/First%20Schedule")).toContain("Ask about First Schedule…");
  });
  it("never says one question free", () => {
    expect(askBar("/library/act-11-1995/32")).toContain("No account needed.");
    expect(askBar("/library/act-11-1995/32")).not.toMatch(/one question/i);
  });
  it("is only on section pages", () => {
    for (const p of [
      "/library",
      "/library/act-11-1995",
      "/library/sitemap/0.xml",
      "/library/acts/1995",
      "/library/laws/1972",
      "/library/revised-1980/a",
      "/library/acts/1995/x/y",
    ])
      expect(askBar(p)).toBeNull();
  });
  it("escapes what comes from the path", () => {
    const bar = askBar("/library/act-11-1995/%22%3E%3Cscript%3Ealert(1)%3C%2Fscript%3E")!;
    expect(bar).not.toContain("<script>alert");
  });
});

describe("a page with the bar", () => {
  it("has its own ETag", () => {
    expect(barEtag('"abc"')).toBe('"abc-ask1"');
  });
  it("asks R2 with the object's ETag when the browser has the barred copy", () => {
    const h = barConditions(new Headers({ "if-none-match": '"abc-ask1"', "if-modified-since": "x" }));
    expect(h.get("if-none-match")).toBe('"abc"');
    expect(h.get("if-modified-since")).toBeNull();
  });
  it("sends the body to a browser with a copy from before the bar", () => {
    expect(barConditions(new Headers({ "if-none-match": '"abc"' })).get("if-none-match")).toBeNull();
  });
});
