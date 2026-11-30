import { aliasedTable, and, asc, desc, eq, ilike, inArray, like, ne, or, sql } from "drizzle-orm";
import { db } from "./client";
import { gazetteTitle, isGazette } from "./gazette";
import { isJudgment, judgmentTitle } from "./judgment";
import { chunks, docs, links } from "./schema";
import { partTexts, sourceFileUrl } from "./text";

// a doc's title as shown: a law's own; a judgment's from its listing (parties, case number, date: judgment.ts); a
// gazette's as a regulation is cited (subject, Gazette No. (date): gazette.ts). jDate: a judgment's decision date, a
// gazette's date (meta.certified).
const titleCols = {
  title: docs.title,
  jCase: sql<string | null>`${docs.meta}->>'case'`,
  jDate: sql<string | null>`coalesce(${docs.meta}->>'date', ${docs.meta}->>'certified')`,
  jParties: sql<string | null>`${docs.meta}->>'parties'`,
};
type Titled = { title: string | null; jCase: string | null; jDate: string | null; jParties: string | null };
/** The row with its display title, and for a judgment `decided` (YYYY-MM-DD). */
function named<T extends Titled & { docKey?: string; key?: string }>({ jCase, jDate, jParties, ...r }: T) {
  const key = r.docKey ?? r.key ?? "";
  const judgment = isJudgment(key);
  return {
    ...r,
    title: judgment
      ? (judgmentTitle({ case: jCase, date: jDate, parties: jParties }) ?? r.title)
      : isGazette(key)
        ? gazetteTitle({ key, title: r.title, date: jDate })
        : r.title,
    ...(judgment && { decided: jDate }),
  };
}

const docCols = { key: docs.key, kind: docs.kind, ...titleCols, year: docs.year, commenced: docs.commenced };
// uuid and part find a chunk's text in R2 (withText); callers get `text` in their place
const chunkCols = {
  id: chunks.id,
  docKey: chunks.docKey,
  seq: chunks.seq,
  label: chunks.label,
  path: chunks.path,
  uuid: chunks.uuid,
  part: chunks.part,
};

type Ref = { docKey: string; uuid: string; part: number };

/** uuid -> text for the chunks asked: their docs' part keys from kb.docs, the parts from R2 (cached). */
async function textsOf(refs: Ref[]) {
  const out = new Map<string, string>();
  if (!refs.length) return out;
  const keys = [...new Set(refs.map((r) => r.docKey))];
  const ds = await db.select({ key: docs.key, parts: docs.parts }).from(docs).where(inArray(docs.key, keys));
  const partsOf = new Map(ds.map((d) => [d.key, d.parts]));
  const byPart = new Map<string, Ref[]>();
  for (const r of refs) {
    const k = partsOf.get(r.docKey)?.[r.part];
    if (k) byPart.set(k, [...(byPart.get(k) ?? []), r]);
  }
  await Promise.all(
    [...byPart].map(async ([k, rs]) => {
      const t = await partTexts(k);
      for (const r of rs) out.set(r.uuid, t.get(r.uuid) ?? "");
    }),
  );
  return out;
}

/** Rows with their text in place of uuid and part. */
async function withText<T extends Ref>(rows: T[]) {
  const t = await textsOf(rows);
  return rows.map(({ uuid, part, ...r }) => ({ ...r, text: t.get(uuid) ?? "" }));
}

export async function docWithChunks(key: string) {
  const [doc] = await db.select(docCols).from(docs).where(eq(docs.key, key));
  if (!doc) return null;
  const parts = await db.select(chunkCols).from(chunks).where(eq(chunks.docKey, key)).orderBy(asc(chunks.seq));
  return { ...named(doc), chunks: await withText(parts) };
}

/** The law's stored source file, signed for the viewer: a PDF, or the HTML page it was built from. null when none. */
export async function docSource(key: string) {
  const [d] = await db.select({ sourceKey: docs.sourceKey }).from(docs).where(eq(docs.key, key));
  if (!d?.sourceKey) return null;
  return {
    kind: d.sourceKey.endsWith(".pdf") ? ("pdf" as const) : ("html" as const),
    url: await sourceFileUrl(d.sourceKey),
  };
}

/** Every law that changed this one (any part of it, or the whole law), with its earliest date, oldest first: the
 *  law's timeline. One small row per amending law; the join stays in the database. */
export async function lawChanges(key: string) {
  return db
    .select({ by: links.srcDoc, title: docs.title, date: sql<string | null>`min(${links.date})` })
    .from(links)
    .leftJoin(docs, eq(docs.key, links.srcDoc))
    .where(and(eq(links.dstDoc, key), inArray(links.kind, [...CHANGE_KINDS, "amends_act", "repeals_act"])))
    .groupBy(links.srcDoc, docs.title)
    .orderBy(sql`min(${links.date})`);
}

/** A law's title, key and source link, for the viewer. */
export async function docInfo(key: string) {
  const [d] = await db
    .select({ key: docs.key, ...titleCols, sourceUrl: docs.sourceUrl })
    .from(docs)
    .where(eq(docs.key, key));
  return d ? named(d) : null;
}

/** Chunks by id, each with its law's title; ids no longer in the corpus are left out. */
export async function chunksById(ids: number[]) {
  if (!ids.length) return [];
  return withText(
    (
      await db
        .select({ ...chunkCols, ...titleCols })
        .from(chunks)
        .innerJoin(docs, eq(docs.key, chunks.docKey))
        .where(inArray(chunks.id, ids))
    ).map(named),
  );
}

export type Direction = "out" | "in";

/**
 * Links of a chunk, or of a whole doc when chunkId is left out. "out": what it amends or cites; "in": what amends
 * or cites it. An "in" link whose target the ETL did not resolve to a chunk (dst_chunk null) shows only on the doc.
 * `text` keeps the links whose context has every one of its words (ILIKE; one doc's links, not the whole table).
 */
export async function linksOf(
  target: { docKey: string; chunkId?: number | null },
  direction: Direction,
  opts: { kinds?: string[]; text?: string; limit?: number } = {},
) {
  const { kinds, text, limit = 50 } = opts;
  const words = (text ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => `%${w.replace(/[\\%_]/g, "\\$&")}%`);
  const { docKey, chunkId } = target;
  // a chunk id is unique across a law's alias keys (chapter:203, cap1956:203): match it alone, not with dst_doc
  const where =
    direction === "out"
      ? chunkId != null
        ? eq(links.srcChunk, chunkId)
        : eq(links.srcDoc, docKey)
      : chunkId != null
        ? eq(links.dstChunk, chunkId)
        : // what refers to a law from outside it: its own "under section 12" links (docs/LINKS.md) stay out
          and(eq(links.dstDoc, docKey), ne(links.srcDoc, docKey));
  return (
    db
      .select()
      .from(links)
      .where(
        and(
          where,
          kinds?.length ? inArray(links.kind, kinds) : undefined,
          ...words.map((w) => ilike(links.context, w)),
        ),
      )
      // "in" newest first: a section can have hundreds of regulations made under it, and the cap must not cut the ones
      // in force (s. 20 of act:1/1969: the walk's list stopped in 2017, chat-regulations s1)
      .orderBy(direction === "in" ? desc(links.date) : asc(links.date))
      .limit(Math.min(limit, 50))
  ); // a Code's whole-doc list runs to thousands: narrow by chunk, kinds or text
}

export const CHANGE_KINDS = ["amends", "inserts", "replaces", "repeals"];

const SECTION_MAX = 8; // chunks of one section returned by sectionsOf; ponytail: a longer one is cut, `more` says so

/** The whole sections the chunks are in, in the order asked: each section's first chunk and its "(cont.)" chunks, up
 *  to SECTION_MAX; when a section goes on, its last chunk returned carries `more`, the next chunk's id. */
type Read = Awaited<ReturnType<typeof chunksById>>[number] & { more?: number };
export async function sectionsOf(chunkIds: number[]): Promise<Read[]> {
  if (!chunkIds.length) return [];
  const head = await withHeads(chunkIds);
  const heads = await chunksById([...new Set(head.values())]);
  const parts = await Promise.all(
    heads.map(async (h) => {
      const run = await db
        .select({ ...chunkCols, ...titleCols })
        .from(chunks)
        .innerJoin(docs, eq(docs.key, chunks.docKey))
        .where(
          and(
            eq(chunks.docKey, h.docKey),
            sql`${chunks.seq} between ${h.seq + 1} and ${h.seq + SECTION_MAX - 1}`,
            eq(chunks.path, `${h.path} (cont.)`),
          ),
        )
        .orderBy(asc(chunks.seq));
      const sec: Read[] = [h];
      for (const c of await withText(run.map(named)))
        if (c.seq === sec.at(-1)!.seq + 1) sec.push(c);
        else break;
      if (sec.length === SECTION_MAX) {
        const [next] = await db
          .select({ id: chunks.id })
          .from(chunks)
          .where(
            and(eq(chunks.docKey, h.docKey), eq(chunks.seq, h.seq + SECTION_MAX), eq(chunks.path, `${h.path} (cont.)`)),
          );
        if (next) sec[sec.length - 1] = { ...sec.at(-1)!, more: next.id };
      }
      return [h.id, h.path ? sec : [h]] as [number, Read[]];
    }),
  );
  const byHead = new Map(parts);
  const asked = new Map((await chunksById(chunkIds)).map((c) => [c.id, c]));
  const seen = new Set<number>();
  return chunkIds.flatMap((id) => {
    const sec = byHead.get(head.get(id)!) ?? [];
    const own = asked.get(id); // a chunk past the cut still comes back itself
    return (own && !sec.some((c) => c.id === id) ? [...sec, own] : sec).filter(
      (c) => !seen.has(c.id) && seen.add(c.id),
    );
  });
}

/** Each chunk with the chunk its section starts in (itself unless it is a "(cont.)" chunk). Change links point at
 *  the section's first chunk (the ETL resolves "section 22" to it), so the rest of the section shares its changes. */
async function withHeads(chunkIds: number[]) {
  const rows = await db
    .select({
      id: chunks.id,
      head: sql<number | null>`(select h.id from kb.chunks h where h.doc_key = "chunks".doc_key and h.seq < "chunks".seq
        and h.path = left("chunks".path, -8) order by h.seq desc limit 1)`.mapWith(Number),
    })
    .from(chunks)
    .where(and(inArray(chunks.id, chunkIds), like(chunks.path, "% (cont.)")));
  const head = new Map(chunkIds.map((id) => [id, id]));
  for (const r of rows) if (r.head) head.set(r.id, r.head);
  return head;
}

/** Judgments' and gazettes' display titles by key (search hits carry only the stored title): one small row each. */
export async function shownTitles(keys: string[]) {
  const ks = [...new Set(keys.filter((k) => isJudgment(k) || isGazette(k)))];
  if (!ks.length) return new Map<string, string>();
  const rows = await db
    .select({ key: docs.key, ...titleCols })
    .from(docs)
    .where(inArray(docs.key, ks));
  return new Map(rows.map((r) => [r.key, named(r).title ?? r.key]));
}

/** The judgments that cite a section, newest first: one row each, with the passage to open (the first passage of
 *  the opinion that cites it; the case details when only the court's listing names the section). Links point at the
 *  section's first chunk, so a "(cont.)" chunk asks for its head's. Small rows; the join stays in the database. */
export async function citedBy(chunkId: number | number[], limit?: number) {
  const target = toTarget(chunkId);
  const src = aliasedTable(chunks, "src");
  const rows = await db
    .select({
      key: links.srcDoc,
      ...titleCols,
      chunkId: sql<number>`(array_agg(${links.srcChunk} order by (${src.seq} = 0), ${src.seq}))[1]`.mapWith(Number),
      total: sql<number>`count(*) over ()`.mapWith(Number),
    })
    .from(links)
    .innerJoin(docs, eq(docs.key, links.srcDoc))
    .innerJoin(src, eq(src.id, links.srcChunk))
    .where(and(eq(links.kind, "cites"), target, eq(docs.kind, "judgment")))
    .groupBy(links.srcDoc, docs.key) // docs.key is the primary key: its other columns may be selected
    .orderBy(sql`${docs.meta}->>'date' desc nulls last`, links.srcDoc)
    .limit(limit ?? 100_000); // the first few for the panel (a Constitution Article is cited by ~1,000); all on Show all
  return {
    total: rows[0]?.total ?? 0,
    judgments: rows.map((r) => {
      const { key, ...n } = named(r);
      return { docKey: key, chunkId: n.chunkId, title: n.title ?? key, decided: n.decided ?? null };
    }),
  };
}

/** Which laws changed a section, and when (one row per amending law, earliest date): the source panel's marks on the
 *  timeline. No texts: the clauses are the history page's (changesInto). */
export async function changedBy(chunkId: number | number[]) {
  return db
    .select({ by: links.srcDoc, title: docs.title, date: sql<string | null>`min(${links.date})` })
    .from(links)
    .leftJoin(docs, eq(docs.key, links.srcDoc))
    .where(and(toTarget(chunkId), inArray(links.kind, CHANGE_KINDS)))
    .groupBy(links.srcDoc, docs.title)
    .orderBy(sql`min(${links.date})`);
}

/** Links that land on a section. One chunk: it, or for a "(cont.)" chunk its head, found inside the same statement
 *  (one round trip). Several (heads: an Article in every Constitution edition, public-law): any of them. */
function toTarget(chunkId: number | number[]) {
  if (Array.isArray(chunkId)) return inArray(links.dstChunk, chunkId.length ? chunkId : [-1]);
  const head = sql`(select h.id from kb.chunks h join kb.chunks c on c.id = ${chunkId} where c.path like '% (cont.)'
    and h.doc_key = c.doc_key and h.seq < c.seq and h.path = left(c.path, -8) order by h.seq desc limit 1)`;
  return or(eq(links.dstChunk, chunkId), eq(links.dstChunk, head));
}

/** A Constitution Article's head chunk in every edition (1978 and each consolidation): links to an Article land on
 *  whichever edition the citing text was resolved to (41A: on the 20th edition; 126: on the 1978 text). */
export async function articleHeads(label: string) {
  const rows = await db
    .select({ id: chunks.id })
    .from(chunks)
    .where(
      and(
        like(chunks.docKey, "constitution%"),
        eq(chunks.label, label),
        sql`coalesce(${chunks.path}, '') not like '% (cont.)'`,
      ),
    );
  return rows.map((r) => r.id);
}

/** Where an amending section lands: the first section of another law it changes, with that law's title (one
 *  statement); null for an ordinary section. */
export async function amendsOf(docKey: string, chunkId: number) {
  const [t] = await db
    .select({
      docKey: links.dstDoc,
      title: docs.title,
      label: links.dstLabel,
      chunkId: links.dstChunk,
      kind: links.kind,
    })
    .from(links)
    .leftJoin(docs, eq(docs.key, links.dstDoc))
    .where(and(eq(links.srcChunk, chunkId), ne(links.dstDoc, docKey), inArray(links.kind, CHANGE_KINDS)))
    .orderBy(asc(links.id))
    .limit(1);
  return t ?? null;
}

/** The changes made to chunks' sections: each change link with its amending chunk (label, text) and law title,
 *  oldest first; dstChunk is the chunk asked for. By dst_chunk alone, so every alias key of the law is covered. */
export async function changesInto(chunkIds: number[]) {
  if (!chunkIds.length) return [];
  const head = await withHeads(chunkIds);
  const src = aliasedTable(chunks, "src");
  const rows = await db
    .select({
      dstChunk: links.dstChunk,
      kind: links.kind,
      date: links.date,
      srcDoc: links.srcDoc,
      srcChunk: links.srcChunk,
      srcTitle: docs.title,
      srcLabel: src.label,
      srcUuid: src.uuid,
      srcPart: src.part,
      context: links.context,
    })
    .from(links)
    .leftJoin(src, eq(src.id, links.srcChunk))
    .leftJoin(docs, eq(docs.key, links.srcDoc))
    .where(
      and(inArray(links.dstChunk, [...new Set([...chunkIds, ...head.values()])]), inArray(links.kind, CHANGE_KINDS)),
    )
    .orderBy(asc(links.date));
  const texts = await textsOf(
    rows.flatMap((r) => (r.srcUuid != null ? [{ docKey: r.srcDoc, uuid: r.srcUuid, part: r.srcPart! }] : [])),
  );
  const withSrc = rows.map(({ srcUuid, srcPart, ...r }) => ({
    ...r,
    srcText: srcUuid != null ? (texts.get(srcUuid) ?? "") : null,
  }));
  return chunkIds.flatMap((id) =>
    withSrc.filter((r) => r.dstChunk === id || r.dstChunk === head.get(id)).map((r) => ({ ...r, dstChunk: id })),
  );
}

/** Per chunk: how many amending sections changed its section, the last change's date, and whether one repealed it. */
export async function changeStatus(chunkIds: number[]) {
  const by = new Map<number, Awaited<ReturnType<typeof changesInto>>>();
  for (const r of await changesInto(chunkIds)) by.set(r.dstChunk!, [...(by.get(r.dstChunk!) ?? []), r]);
  return [...by].map(([chunkId, rs]) => {
    const dates = rs
      .map((r) => r.date)
      .filter((d): d is string => !!d)
      .sort();
    const rep = rs
      .filter((r) => r.kind === "repeals" && r.date)
      .map((r) => r.date!)
      .sort();
    return {
      chunkId,
      changes: new Set(rs.map((r) => r.srcChunk)).size,
      last: dates.at(-1) ?? null,
      repealed: rep.at(-1) ?? null,
    };
  });
}

/** The later gazettes that amend or rescind each of these gazettes, oldest first: small rows, from the links. */
export async function laterGazettes(keys: string[]) {
  const ks = [...new Set(keys.filter(isGazette))];
  if (!ks.length) return [];
  return db
    .select({ dstDoc: links.dstDoc, kind: links.kind, srcDoc: links.srcDoc, date: links.date })
    .from(links)
    .where(and(inArray(links.dstDoc, ks), inArray(links.kind, ["amends", "rescinds"]), like(links.srcDoc, "gazette:%")))
    .orderBy(asc(links.date), links.srcDoc);
}

/** What the public Coverage page counts, in one query that returns one row: Acts and Laws, Revised Edition chapters
 *  (1956 and 1980), judgments (Supreme Court and Court of Appeal), gazettes, the amendments followed (change links
 *  into a section), and the last publish. */
export async function coverageCounts() {
  const { rows } = await db.execute<{
    acts: number;
    chapters: number;
    judgments: number;
    gazettes: number;
    amendments: number;
    updated: string | null;
  }>(sql`
    select
      (select count(*)::int from ${docs} where ${docs.key} like 'act:%' or ${docs.key} like 'law:%') as acts,
      (select count(*)::int from ${docs} where ${docs.key} like 'cap:%' or ${docs.key} like 'cap1956:%') as chapters,
      (select count(*)::int from ${docs} where ${docs.key} like 'ca:%' or ${docs.key} like 'sc:%') as judgments,
      (select count(*)::int from ${docs} where ${docs.key} like 'gazette:%') as gazettes,
      (select count(*)::int from ${links} where ${inArray(links.kind, CHANGE_KINDS)}) as amendments,
      (select max(${docs.publishedAt})::text from ${docs}) as updated`);
  return rows[0]!;
}

/** Every law for the public library (no judgments, no gazettes): key, title, year. Small rows, read once per rebuild. */
export async function lawList() {
  return db
    .select({ key: docs.key, title: docs.title, year: docs.year })
    .from(docs)
    .where(
      or(
        like(docs.key, "act:%"),
        like(docs.key, "law:%"),
        like(docs.key, "ord:%"),
        like(docs.key, "cap:%"),
        like(docs.key, "cap1956:%"),
        like(docs.key, "constitution%"),
        like(docs.key, "amendment:%"),
      ),
    )
    .orderBy(desc(docs.year), docs.key);
}

/** Sites whose PDFs are the official print (Government Printer, Parliament): only these are shown beside the text. */
const OFFICIAL = /^https?:\/\/(www\.)?(parliament\.lk|documents\.gov\.lk)\//;

/** A law's contents for the public pages: its chunks in order (ids, labels, paths, where their text is; no text),
 *  and `pdf`, its stored source file when that is an official PDF (else null; never the source's address). */
export async function lawContents(key: string) {
  const [doc] = await db
    .select({ ...docCols, sourceUrl: docs.sourceUrl, sourceKey: docs.sourceKey, parts: docs.parts })
    .from(docs)
    .where(eq(docs.key, key));
  if (!doc) return null;
  const { sourceUrl, sourceKey, ...d } = doc;
  const rows = await db
    .select({ id: chunks.id, label: chunks.label, path: chunks.path, uuid: chunks.uuid, part: chunks.part })
    .from(chunks)
    .where(eq(chunks.docKey, key))
    .orderBy(asc(chunks.seq));
  const pdf = sourceKey?.endsWith(".pdf") && OFFICIAL.test(sourceUrl ?? "") ? sourceKey : null;
  return { ...named(d), pdf, chunks: rows };
}

/** The text of some chunks of one law (a section's pieces), in the order given, from the law's text parts in R2
 *  (`parts` from lawContents): no Neon read. */
export async function chunkTexts(parts: string[] | null, refs: { uuid: string; part: number }[]) {
  const keys = [...new Set(refs.map((r) => parts?.[r.part]).filter((k): k is string => !!k))];
  const texts = await Promise.all(keys.map((k) => partTexts(k)));
  return refs.map((r) => texts[keys.indexOf(parts?.[r.part] ?? "")]?.get(r.uuid) ?? "");
}

/** The library sitemap's share `shard` of `of`: every law in it (by a hash of its key) with its sections' labels in
 *  order, heads only (no "(cont.)"), no text. Small rows: a key and a label each. */
export async function sitemapLaws(shard: number, of: number) {
  const rows = await db.execute<{ key: string; labels: (string | null)[] }>(sql`
    select d.key, array_agg(c.label order by c.seq) filter (where c.label is not null) as labels
    from kb.docs d left join kb.chunks c on c.doc_key = d.key and coalesce(c.path, '') not like '% (cont.)'
    where (d.key ~ '^(act|law|cap|cap1956|amendment):' or d.key ~ '^constitution')
      and mod(abs(hashtext(d.key)), ${of}) = ${shard}
    group by d.key order by d.key`);
  return rows.rows.map((r) => ({ key: r.key, labels: (r.labels ?? []).filter((l): l is string => !!l) }));
}
