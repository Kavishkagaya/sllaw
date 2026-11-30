// The public law pages' URLs and names (PREVIEW, public-law): act:11/1995 <-> act-11-1995, a section by its label.

/** The library's kinds, in the order a lawyer looks for them; each has its own listing page under /library/<slug>. */
export const KINDS = [
  {
    slug: "constitution",
    name: "Constitution",
    list: "parts",
    test: (k: string) => /^(constitution|amendment)/.test(k),
  },
  { slug: "acts", name: "Acts", list: "years", test: (k: string) => k.startsWith("act:") },
  { slug: "laws", name: "Laws, 1972 to 1978", list: "years", test: (k: string) => k.startsWith("law:") },
  { slug: "revised-1980", name: "Revised Edition 1980", list: "az", test: (k: string) => k.startsWith("cap:") },
  {
    slug: "revised-1956",
    name: "Legislative Enactments 1956",
    list: "az",
    test: (k: string) => k.startsWith("cap1956:"),
  },
] as const;
export type Kind = (typeof KINDS)[number];
export const kindOf = (key: string) => KINDS.find((k) => k.test(key)) ?? KINDS[1];

// the 1978 Constitution's key is plain "constitution"; /law/constitution is the kind's page, so the law is
// /law/constitution-1978
export const slugOf = (key: string) =>
  key === "constitution" ? "constitution-1978" : key.replace(":", "-").replaceAll("/", "-");

export function keyOf(slug: string) {
  if (slug === "constitution-1978") return "constitution";
  const [kind, ...rest] = slug.split("-");
  if (rest.length === 2 && /^\d{4}$/.test(rest[1] ?? "")) return `${kind}:${rest[0]}/${rest[1]}`;
  return `${kind}:${rest.join("-")}`;
}

export type Head = { id: number; label: string | null; path: string | null };

/** A chunk's path "Part VII — AWARDS › section 32 — Application for setting aside." as its part and heading. */
export function splitPath(path: string | null) {
  const segs = (path ?? "").split("›").map((s) => s.trim());
  const last = segs.pop() ?? "";
  const [name, note] = last.split(/\s+—\s+/);
  return { part: segs.join(" › ") || null, note: note?.replace(/\.$/, "") ?? null, name: name ?? "" };
}

/** "PART VII — APPLICATION TO COURTS" -> "Part VII, Application to courts": headings stored in capitals, read aloud. */
export function partName(part: string) {
  const [n, t] = part.split(/\s+—\s+/);
  if (!t) return n ?? part;
  const words = t.match(/[a-z]/) ? t : t.toLowerCase().replace(/^./, (c) => c.toUpperCase());
  return `${n}, ${words}`;
}

/** The sections a reader moves between: a law's head chunks with a label, in order (their pieces folded in). */
export const sectionsOf = (chunks: Head[]) => chunks.filter((c) => c.label && !c.path?.endsWith("(cont.)"));

/** "Section 32", "Article 126": what a section is called in a title. */
export function sectionName(key: string, h: Head) {
  const n = splitPath(h.path).name;
  if (n && /\d/.test(n)) return n.charAt(0).toUpperCase() + n.slice(1);
  return /^(constitution|amendment)/.test(key) ? `Article ${h.label}` : (h.label ?? "");
}

/** The library rows every listing page reads. */
export type Row = { slug: string; title: string; name: string; year: number | null; kind: string };

/** A law's contents: its sections grouped under their Part or Chapter. The group comes from the section's own path
 *  ("Part VII — AWARDS › section 32") or, where sections carry none (the Constitution's "Article 1"), from the
 *  heading chunk before them ("Chapter 1 — THE PEOPLE"). The law's opening (no path) is not a section. */
export function contentsOf(chunks: Head[]) {
  const groups: { part: string | null; secs: Head[] }[] = [];
  let current: string | null = null;
  for (const c of chunks) {
    if (c.path?.endsWith("(cont.)")) continue;
    if (!c.label) {
      if (c.path && !c.path.includes("›")) current = c.path;
      continue;
    }
    const part = splitPath(c.path).part ?? current;
    const last = groups.at(-1);
    if (last && last.part === part) last.secs.push(c);
    else groups.push({ part, secs: [c] });
  }
  return groups;
}
