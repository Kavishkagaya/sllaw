import { describe, expect, it } from "vitest";
import { joinPieces, keyOf, officialSource, sectionOf, sectionsOf, slugOf } from "./public-law";

describe("library slugs", () => {
  it("round-trips every law kind", () => {
    for (const k of [
      "act:11/1995",
      "law:4/1978",
      "cap:101",
      "cap:235@5648", // the second Chapter 235 of the 1980 listing
      "cap1956:75",
      "amendment:21",
      "constitution",
      "constitution:17",
    ])
      expect(keyOf(slugOf(k))).toBe(k);
    expect(slugOf("act:11/1995")).toBe("act-11-1995");
    expect(slugOf("constitution")).toBe("constitution-1978");
  });
  it("refuses judgments, gazettes and junk", () => {
    for (const s of ["sc-appeal-12-2019", "ca-writ-1-2020", "gazette-2100-12", "act-11", "x", "act-1-1995-x"])
      expect(keyOf(s)).toBeNull();
  });
});

const c = (id: number, label: string | null, path: string | null) => ({ id, label, path });
const law = [
  c(1, null, null),
  c(2, null, "PART I — ARBITRATION"),
  c(3, "1", "PART I — ARBITRATION › section 1 — Short title."),
  c(4, "2", "PART I — ARBITRATION › section 2 — Agreement."),
  c(5, null, "PART I — ARBITRATION › section 2 — Agreement. (cont.)"),
  c(6, null, "PART I — ARBITRATION › section 2 — Agreement."), // a piece stored without (cont.)
  c(7, "3", "PART I — ARBITRATION › section 3 — Courts."),
  c(8, "Schedule", "Schedule"),
  c(9, "Schedule", "Schedule"),
];

describe("sections", () => {
  it("numbers repeated labels", () => {
    expect(sectionsOf(law).map((s) => s.slug)).toEqual(["1", "2", "3", "Schedule", "Schedule-2"]);
  });
  it("joins every piece of a section and finds its neighbours", () => {
    const s = sectionOf(law, "2")!;
    expect(s.pieces.map((p) => p.id)).toEqual([4, 5, 6]);
    expect([s.prev?.slug, s.next?.slug]).toEqual(["1", "3"]);
    expect(sectionOf(law, "Schedule-2")?.head.id).toBe(9);
    expect(sectionOf(law, "Schedule-2")?.pieces.map((p) => p.id)).toEqual([9]);
    expect(sectionOf(law, "9")).toBeNull();
  });
  it("runs on a piece cut mid-sentence", () => {
    expect(joinPieces(["The court may", "set aside."])).toBe("The court may set aside.");
    expect(joinPieces(["(1) First.", "(2) Second."])).toBe("(1) First.\n\n(2) Second.");
  });
});

describe("source link", () => {
  it("links only a government site's document", () => {
    expect(officialSource("https://www.parliament.lk/uploads/acts/gbills/english/6123.pdf")?.site).toBe(
      "parliament.lk",
    );
    expect(officialSource("https://documents.gov.lk/files/act/1995/11/11-1995_E.pdf")?.site).toBe("documents.gov.lk");
    for (const u of [
      "https://www.lankalaw.net/2019/04/arbitration-act.html",
      "http://www.commonlii.org/lk/legis/num_act/aa111995135/",
      "https://citizenslanka.org/wp-content/uploads/x.pdf",
      "https://parliament.lk.evil.com/x.pdf",
      "https://documents.gov.lk.example.org/x.pdf",
      null,
    ])
      expect(officialSource(u)).toBeNull();
  });
});
