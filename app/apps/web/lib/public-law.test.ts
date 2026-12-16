import { describe, expect, it } from "vitest";
import {
  breadcrumbLd,
  fullTitle,
  joinPieces,
  keyOf,
  lawUrls,
  ldJson,
  legislationLd,
  officialSource,
  sectionOf,
  sectionsOf,
  sitePaths,
  slugOf,
  websiteLd,
  yearPaths,
} from "./public-law";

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

describe("search titles and structured data (indexnow-schema)", () => {
  it("names a law with its number and year once", () => {
    expect(fullTitle("act:11/1995", "Arbitration Act, No. 11 of 1995")).toBe("Arbitration Act, No. 11 of 1995");
    expect(fullTitle("act:1/1950", "Stock")).toBe("Stock Act No. 1 of 1950");
    expect(fullTitle("act:6/1950", "Plant Protection (Amendment) Act")).toBe(
      "Plant Protection (Amendment) Act, No. 6 of 1950",
    );
    expect(fullTitle("act:4/2030", null)).toBe("Act No. 4 of 2030");
    expect(fullTitle("cap:24", "Affidavits")).toBe("Affidavits (Chapter 24)");
    expect(fullTitle("cap:235@5648", "Masters Attendant")).toBe("Masters Attendant (Chapter 235)");
    expect(fullTitle("cap1956:75", "Abolition of Slavery")).toBe("Abolition of Slavery (Chapter 75, 1956 edition)");
    expect(legislationLd("amendment:17", "17th Amendment", null)).toMatchObject({
      legislationIdentifier: "Amendment No. 17 to the Constitution",
    });
    expect(fullTitle("constitution", "Constitution of the Democratic Socialist Republic of Sri Lanka")).toBe(
      "Constitution of the Democratic Socialist Republic of Sri Lanka",
    );
  });

  it("lists a law's page and its sections' pages", () => {
    expect(
      lawUrls("act:11/1995", [
        { id: 1, label: "1", path: null },
        { id: 2, label: "Schedule", path: null },
        { id: 3, label: "Schedule", path: null },
      ]),
    ).toEqual([
      "https://hulft.app/library/act-11-1995",
      "https://hulft.app/library/act-11-1995/1",
      "https://hulft.app/library/act-11-1995/Schedule",
      "https://hulft.app/library/act-11-1995/Schedule-2",
    ]);
  });

  it("ends the breadcrumb at the page, with a URL on every other item", () => {
    const ld = breadcrumbLd(
      [
        ["Library", "/library"],
        ["Acts", "/library/acts"],
        ["Part VII", null],
      ],
      "Section 32",
    );
    expect(ld.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Library", item: "https://hulft.app/library" },
      { "@type": "ListItem", position: 2, name: "Acts", item: "https://hulft.app/library/acts" },
      { "@type": "ListItem", position: 3, name: "Section 32" },
    ]);
  });

  it("describes a section as part of its law", () => {
    const ld = legislationLd("act:11/1995", "Arbitration Act, No. 11 of 1995", 1995, {
      name: "Section 32",
      slug: "32",
    });
    expect(ld).toMatchObject({
      "@type": "Legislation",
      name: "Section 32, Arbitration Act, No. 11 of 1995",
      url: "https://hulft.app/library/act-11-1995/32",
      isPartOf: { legislationIdentifier: "Act No. 11 of 1995", legislationDate: "1995", legislationType: "Act" },
    });
    expect(legislationLd("cap:24", "Affidavits", 1980)).not.toHaveProperty("legislationDate");
  });

  it("never lets a title close the script tag", () => {
    expect(ldJson({ name: "</script><b>" })).not.toContain("<");
  });
});

describe("site name and auth pages in search (site-name)", () => {
  it("names the site Hulft, with Hulft Law as the fallback", () => {
    expect(websiteLd()).toEqual({
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "Hulft",
      alternateName: "Hulft Law",
      url: "https://hulft.app/",
    });
  });

  it("keeps sign-in and sign-up out of the sitemap", () => {
    const paths = sitePaths();
    expect(paths).not.toContain("/sign-in");
    expect(paths).not.toContain("/sign-up");
    expect(paths).toContain("/");
    expect(paths).toContain("/contact");
  });

  it("lists each year a kind has a law in, and no future year", () => {
    expect(
      yearPaths([
        { kind: "acts", year: 1995 },
        { kind: "acts", year: 1995 },
        { kind: "acts", year: 2102 },
      ]),
    ).toEqual(["/library/acts/1995"]);
  });
});
