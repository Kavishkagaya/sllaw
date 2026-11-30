// The public law pages' URLs and names (public-law #99): act:11/1995 <-> act-11-1995, a section by its label.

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

/** A library slug's law key, or null for anything that is not a law we publish (judgments and gazettes are not
 *  public pages: /library/sc-... is a 404). */
export function keyOf(slug: string): string | null {
  if (slug === "constitution-1978") return "constitution";
  const m = slug.match(/^(act|law)-(\w+)-(\d{4})$/) ?? slug.match(/^(cap|cap1956|amendment|constitution)-([\w@]+)$/);
  if (!m) return null;
  return m[3] ? `${m[1]}:${m[2]}/${m[3]}` : `${m[1]}:${m[2]}`;
}

export type Head = { id: number; label: string | null; path: string | null };
/** A head chunk with where its text is (lawContents). */
export type Chunk = Head & { uuid: string; part: number };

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

const isCont = (c: Head) => !!c.path?.endsWith("(cont.)");

/** The sections a reader moves between: a law's head chunks with a label, in order, each with its URL slug: the
 *  label, and a repeated label (a law's second "Schedule") "-2", "-3". */
export function sectionsOf<T extends Head>(chunks: T[]) {
  const seen = new Map<string, number>();
  return chunks
    .filter((c) => c.label && !isCont(c))
    .map((c) => {
      const n = (seen.get(c.label!) ?? 0) + 1;
      seen.set(c.label!, n);
      return { ...c, slug: n > 1 ? `${c.label}-${n}` : c.label! };
    });
}

/** One section by its slug: its head, every piece of it (the chunks after the head whose path names the same section,
 *  "(cont.)" or not), and the sections either side. null when the law has no such section. */
export function sectionOf<T extends Head>(chunks: T[], slug: string) {
  const secs = sectionsOf(chunks);
  const at = secs.findIndex((s) => s.slug === slug);
  if (at < 0) return null;
  const head = secs[at]!;
  const base = (p: string | null) => (p ?? "").replace(/\s*\(cont\.\)\s*$/, "");
  const pieces: T[] = [];
  for (const c of chunks.slice(chunks.findIndex((c) => c.id === head.id))) {
    if (pieces.length && ((c.label && !isCont(c)) || base(c.path) !== base(head.path))) break;
    pieces.push(c);
  }
  return { head, pieces, prev: secs[at - 1] ?? null, next: secs[at + 1] ?? null };
}

/** A section's pieces as one text: a piece that stops mid-sentence runs on with a space, else a paragraph break. */
export const joinPieces = (texts: string[]) =>
  texts.reduce((t, x) => (t ? (/[.:;—-]\s*$/.test(t) ? `${t}\n\n${x.trim()}` : `${t} ${x.trim()}`) : x.trim()), "");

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
  const slugs = new Map(sectionsOf(chunks).map((s) => [s.id, s.slug]));
  const groups: { part: string | null; secs: (Head & { slug: string })[] }[] = [];
  let current: string | null = null;
  for (const c of chunks) {
    if (c.path?.endsWith("(cont.)")) continue;
    if (!c.label) {
      if (c.path && !c.path.includes("›")) current = c.path;
      continue;
    }
    const part = splitPath(c.path).part ?? current;
    const sec = { ...c, slug: slugs.get(c.id) ?? c.label };
    const last = groups.at(-1);
    if (last && last.part === part) last.secs.push(sec);
    else groups.push({ part, secs: [sec] });
  }
  return groups;
}

/** The official document a public page may link to: only a government site (Parliament, the Government Printer),
 *  never lankalaw or any other copy (user, 2026-11-30). Its host, for the link's text; null for anything else. */
export function officialSource(url: string | null | undefined) {
  const m = url?.match(/^https?:\/\/((?:www\.)?(parliament\.lk|documents\.gov\.lk))\//i);
  return m && url ? { url, site: m[2]!.toLowerCase() } : null;
}
