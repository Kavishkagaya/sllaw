import { describe, expect, it } from "vitest";
import { localPath } from "./local-path";

describe("localPath", () => {
  it("keeps a path on this site with its query", () => {
    expect(localPath("/cases?x=1", "/f")).toBe("/cases?x=1");
    expect(localPath("/cases/abc", "/f")).toBe("/cases/abc");
  });

  it("refuses anything that would leave the site", () => {
    for (const bad of [
      undefined,
      "",
      "cases",
      "https://example.com",
      "//example.com",
      "/\\example.com",
      "/\t/example.com",
      "/\t\\example.com",
      "/\n/example.com",
      "/.//example.com",
      "/a/..//example.com",
      "/%2e//example.com",
      "/./\\example.com",
      "http://[",
    ])
      expect(localPath(bad, "/f"), String(bad)).toBe("/f");
  });
});
