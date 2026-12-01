import { describe, expect, it } from "vitest";
import { keyOf } from "./index";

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
