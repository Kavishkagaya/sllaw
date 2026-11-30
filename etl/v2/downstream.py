"""Stages 7-8 (docs/PIPELINE_V2.md): send what changed, delete what disappeared. Both are dry runs unless told
otherwise, because they change what the app sees (kb.*, the search index).

  publish   per document whose build fingerprint or links changed since it was last published (table `published`):
            its rows are replaced in the schema `kb` of this same database (kb.docs, kb.chunks, kb.links), all
            documents in one transaction run inside Postgres, so nothing leaves the database and the app sees a
            whole release or none of it. The app reads only `kb` (decision 2026-11-08: no separate app copy of the
            corpus; the pipeline's own tables change during a run, kb only after the quality gate). No chunk text
            in the database: kb.docs.parts names the R2 text parts (decision 2026-11-07). Before it writes, cleanup
            (VACUUM FULL on public and kb) gives back the space old row versions hold, or Neon Free's 1 GB fills
            (2026-11-18, #84).
  embed     per chunk: same id and text hash in the index -> nothing; else embed (bge-m3). Ids gone -> deleted.
            Reads kb (what the app sees). Target: the live Zilliz collection `chunks` (Int64 id = vid(uuid), see below).
"""
import hashlib, json, os, re, urllib.request

import psycopg2

from psycopg2.extras import execute_values

from etl.v2 import build as B

# kb: what the app reads (app/packages/etl_db). A chunk's id is its vid (an Int64 under 2**53, so a JS number; the
# same id as in Zilliz); its uuid stays beside it. A link's chunks are vids too. Dates come from the build
# (etl/v2/dates.py, in docs.meta); a link is dated by its source law's commencement, as v1 did (etl/docs.py).
KB_SCHEMA = """
CREATE SCHEMA IF NOT EXISTS kb;
CREATE TABLE IF NOT EXISTS kb.docs (key TEXT PRIMARY KEY, kind TEXT NOT NULL, title TEXT, year INT, certified DATE,
    commenced DATE, commencement JSONB, long_title TEXT, source_url TEXT, parts TEXT[] NOT NULL, meta JSONB,
    published_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
-- the stored file the law was built from (R2 source/<sha256>.<ext>, pdf or html): the app's viewer shows it (2026-11-15)
ALTER TABLE kb.docs ADD COLUMN IF NOT EXISTS source_key TEXT;
CREATE TABLE IF NOT EXISTS kb.chunks (id BIGINT PRIMARY KEY, uuid UUID NOT NULL UNIQUE,
    doc_key TEXT NOT NULL REFERENCES kb.docs(key) ON DELETE CASCADE, address TEXT NOT NULL UNIQUE, seq INT NOT NULL,
    label TEXT, kind TEXT, path TEXT, part INT NOT NULL, text_hash TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS kb_chunks_doc_idx ON kb.chunks (doc_key, seq);
CREATE INDEX IF NOT EXISTS kb_chunks_label_idx ON kb.chunks (doc_key, label);
CREATE TABLE IF NOT EXISTS kb.links (id BIGSERIAL PRIMARY KEY, src_doc TEXT NOT NULL REFERENCES kb.docs(key) ON DELETE CASCADE,
    src_chunk BIGINT, kind TEXT NOT NULL, dst_doc TEXT NOT NULL, dst_label TEXT, dst_chunk BIGINT, status TEXT, date DATE,
    context TEXT, detail JSONB);
CREATE INDEX IF NOT EXISTS kb_links_src_idx ON kb.links (src_doc);
CREATE INDEX IF NOT EXISTS kb_links_src_chunk_idx ON kb.links (src_chunk);
CREATE INDEX IF NOT EXISTS kb_links_dst_idx ON kb.links (dst_doc, dst_label);
CREATE INDEX IF NOT EXISTS kb_links_dst_chunk_idx ON kb.links (dst_chunk);
-- docs/LINKS.md (2026-11-09): kb.links holds resolved links only (one source, one destination); every citation as
-- read, resolved or not, stays in the pipeline's own `mentions` (kb.mentions had no reader and was dropped, 2026-11-18)
ALTER TABLE kb.links ADD COLUMN IF NOT EXISTS mention_id BIGINT, ADD COLUMN IF NOT EXISTS relation TEXT,
    ADD COLUMN IF NOT EXISTS scope TEXT, ADD COLUMN IF NOT EXISTS law_form TEXT, ADD COLUMN IF NOT EXISTS confidence TEXT,
    ADD COLUMN IF NOT EXISTS in_quote BOOLEAN, ADD COLUMN IF NOT EXISTS span TEXT, ADD COLUMN IF NOT EXISTS span_start INT,
    ADD COLUMN IF NOT EXISTS span_end INT, ADD COLUMN IF NOT EXISTS sub TEXT, ADD COLUMN IF NOT EXISTS dst_type TEXT,
    ADD COLUMN IF NOT EXISTS part TEXT, ADD COLUMN IF NOT EXISTS via_alias BOOLEAN;
CREATE INDEX IF NOT EXISTS kb_links_mention_idx ON kb.links (mention_id);
"""


def vid_sql(col):
    """vid(uuid) in SQL: the uuid's first 48 bits (12 hex digits) + 2**50, equal to vid() below."""
    return f"(('x' || substr(replace({col}::text, '-', ''), 1, 12))::bit(48)::bigint + 1125899906842624)"


def date_sql(expr):
    return f"CASE WHEN pg_input_is_valid({expr}, 'date') THEN ({expr})::date END"


def doc_state(cur):
    """{key: fingerprint to publish}: a hash of what publish writes for the document (its kb.docs fields and its
    chunks), plus a hash of its mentions and links (a relink republishes only the documents whose citations or
    resolved targets changed). Not the build's fingerprint: that moves with the builder's code, and a builder edit
    that changed no output republished all 12,275 documents (cf8ebae, 2026-11-18, #85)."""
    cur.execute("""WITH ch AS (SELECT doc_key, md5(string_agg(concat_ws(',', id::text, address, seq::text, label, kind,
                                   crumb, part::text, text_hash), ';' ORDER BY seq, address)) AS h
                               FROM chunks GROUP BY doc_key),
                        me AS (SELECT src_doc, md5(string_agg(concat_ws(',', kind, dst_doc, dst_name,
                                   array_to_string(labels, ' '), status, start_at, end_at, law_form, confidence,
                                   src_chunk::text, relation, scope, in_quote::text, span, sub, dst_type, context,
                                   detail::text), ';' ORDER BY src_chunk, start_at, kind, dst_doc, id)) AS h
                               FROM mentions GROUP BY src_doc),
                        sa AS (SELECT a, md5(string_agg(b, ';' ORDER BY b)) AS h FROM same_as GROUP BY a)
                   SELECT d.key, md5(concat_ws(',', d.kind, d.title, d.year::text, array_to_string(d.parts, ' '),
                              d.meta::text, l.source_url, f.r2_key)) || '|' || coalesce(ch.h, '') || '|' || coalesce(me.h, '')
                              || '|' || coalesce(sa.h, '')
                   FROM docs d LEFT JOIN documents x ON x.key = d.key LEFT JOIN listings l ON l.id = x.listing_id
                   LEFT JOIN files f ON f.sha256 = d.sha256
                   LEFT JOIN ch ON ch.doc_key = d.key LEFT JOIN me ON me.src_doc = d.key LEFT JOIN sa ON sa.a = d.key""")
    now = dict(cur.fetchall())
    cur.execute("""SELECT src_doc, md5(string_agg(concat_ws(',', src_chunk::text, kind, dst_doc, dst_label, dst_chunk::text,
                     part, via_alias::text), ';' ORDER BY src_chunk, kind, dst_doc, dst_label, dst_chunk, part)) FROM links GROUP BY 1""")
    for k, h in cur.fetchall():
        now[k] = now.get(k, "") + "|" + h
    return now


MARKS = "CREATE TABLE IF NOT EXISTS marks (name TEXT PRIMARY KEY, value TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT NOW())"


def _hash(d):
    return hashlib.md5("\n".join(f"{k}\t{d[k]}" for k in sorted(d)).encode()).hexdigest()


def mark(cur, name, value=None):
    """marks: `gated` = the state hash the quality gate last passed, `embedded` = the kb hash last embedded."""
    cur.execute(MARKS)
    if value is not None:
        cur.execute("""INSERT INTO marks (name, value) VALUES (%s, %s)
                       ON CONFLICT (name) DO UPDATE SET value = EXCLUDED.value, at = NOW()""", (name, value))
    cur.execute("SELECT value FROM marks WHERE name = %s", (name,))
    r = cur.fetchone()
    return r and r[0]


def checked(state, passed=None):
    """-> {state, gated}: a hash of every document's build and links now, and the one the gate last passed. With
    passed=h (the gate just passed state h), records it; refused if the state moved while the gate ran."""
    with state.cursor() as cur:
        now = _hash(doc_state(cur))
        if passed is not None:
            if passed != now:
                raise SystemExit(f"the state changed while the gate ran ({passed} -> {now}): not marked")
            mark(cur, "gated", passed)
        out = {"state": now, "gated": mark(cur, "gated")}
    state.commit()
    return out


def publish(state, apply=False):
    """-> counts; with apply, replaces the changed documents in kb.* in one transaction (all inside the database)."""
    with state.cursor() as cur:
        now = doc_state(cur)
        cur.execute("SELECT key, fingerprint FROM published")
        before = dict(cur.fetchall())
    state.commit()
    changed = [k for k, f in now.items() if before.get(k) != f]
    gone = [k for k in before if k not in now]
    out = {"documents": len(now), "to_publish": len(changed), "to_delete": len(gone)}
    if not apply or not (changed or gone):
        return out
    with state.cursor() as c:
        if mark(c, "gated") != _hash(now):   # only a state the quality gate passed reaches the app
            raise SystemExit("publish refused: the quality gate has not passed this state (etl.v2.run checked)")
    state.commit()
    # its own connection: run.py holds `state` in `with db()`, which in psycopg2 2.9+ is a transaction even with
    # autocommit, and VACUUM refuses to run inside one (run f0fdfce4, 2026-11-18)
    vac = psycopg2.connect(os.environ["V2_DATABASE_URL"])
    try:
        out["mb_before_cleanup"], out["mb_after_cleanup"] = cleanup(vac)
    finally:
        vac.close()
    with state.cursor() as c:
        c.execute(KB_SCHEMA)
        c.execute("CREATE TEMP TABLE pub (key TEXT PRIMARY KEY, fingerprint TEXT NOT NULL) ON COMMIT DROP")
        execute_values(c, "INSERT INTO pub VALUES %s", [(k, now[k]) for k in changed], page_size=5000)
        c.execute("DELETE FROM kb.docs WHERE key IN (SELECT key FROM pub) OR key = ANY(%s)", (gone,))  # cascades
        c.execute(f"""INSERT INTO kb.docs (key, kind, title, year, certified, commenced, commencement, long_title,
                                         source_url, source_key, parts, meta)
                      SELECT d.key, d.kind, d.title, d.year, {date_sql("d.meta->>'certified'")},
                             {date_sql("d.meta->>'commenced'")}, d.meta->'commencement', d.meta->>'long_title',
                             l.source_url, f.r2_key, coalesce(d.parts, '{{}}'), d.meta
                      FROM docs d JOIN pub USING (key) LEFT JOIN documents x ON x.key = d.key
                      LEFT JOIN listings l ON l.id = x.listing_id LEFT JOIN files f ON f.sha256 = d.sha256""")
        c.execute(f"""INSERT INTO kb.chunks (id, uuid, doc_key, address, seq, label, kind, path, part, text_hash)
                      SELECT {vid_sql("c.id")}, c.id, c.doc_key, c.address, c.seq, c.label, c.kind, c.crumb, c.part, c.text_hash
                      FROM chunks c JOIN pub ON pub.key = c.doc_key""")
        c.execute(f"""INSERT INTO kb.links (src_doc, src_chunk, kind, dst_doc, dst_label, dst_chunk, status, date, context, detail,
                                          mention_id, relation, scope, law_form, confidence, in_quote, span, span_start,
                                          span_end, sub, dst_type, part, via_alias)
                      SELECT l.src_doc, {vid_sql("l.src_chunk")}, l.kind, l.dst_doc, l.dst_label, {vid_sql("l.dst_chunk")},
                             'resolved', k.commenced, m.context,
                             coalesce(m.detail, '{{}}'::jsonb) || CASE WHEN l.part IS NULL THEN '{{}}'::jsonb
                                                                       ELSE jsonb_build_object('part', l.part) END,
                             m.id, m.relation, m.scope, m.law_form, m.confidence, m.in_quote, m.span, m.start_at, m.end_at,
                             m.sub, m.dst_type, l.part, l.via_alias
                      FROM links l JOIN mentions m ON m.id = l.mention_id JOIN pub ON pub.key = l.src_doc
                      JOIN kb.docs k ON k.key = l.src_doc
                      UNION ALL   -- editions and old laws that are the same law (etl.graph link), as v1 published them
                      SELECT s.a, NULL, 'same_as', s.b, NULL, NULL, 'resolved', NULL, NULL, NULL,
                             NULL, 'same_as', 'whole_law', NULL, 'high', NULL, NULL, NULL, NULL, NULL, 'law', NULL, NULL
                      FROM same_as s JOIN pub ON pub.key = s.a""")
        c.execute("""INSERT INTO published (key, fingerprint) SELECT key, fingerprint FROM pub
                     ON CONFLICT (key) DO UPDATE SET fingerprint = EXCLUDED.fingerprint, at = NOW()""")
        c.execute("DELETE FROM published WHERE key = ANY(%s)", (gone,))
    state.commit()   # the app sees the whole release at once, or nothing of it
    out["mb_after_publish"] = db_mb(state)
    # the sites first: the PDF copy can run long and Neon closes a connection left idle (the PDFs a page links to
    # are copied minutes later; the first full copy, ~2,764 files, is run once by hand)
    out["library"] = tell_library(state, changed + gone)
    out["library_pdfs"] = sync_library_pdfs(state)
    # and again for kb, now that the release is in: the deleted rows of every republished document are still in
    # its files (a full republish left 205 MB of them until the next publish, run cebb22bc, #85)
    vac = psycopg2.connect(os.environ["V2_DATABASE_URL"])
    try:
        out["mb_after_kb_cleanup"] = cleanup(vac, ("kb",))[1]
    finally:
        vac.close()
    return out


LAW = re.compile(r"^(act|law|cap|cap1956|amendment):|^constitution")


def library_keys(state, keys):
    """The laws whose public pages a release changes: the replaced laws, and the laws the replaced documents (a new
    judgment too) cite or change, whose counts move. Keys only; the join stays in the database."""
    with state.cursor() as c:
        c.execute("SELECT DISTINCT dst_doc FROM kb.links WHERE src_doc = ANY(%s) AND dst_doc IS NOT NULL", (keys,))
        cited = [r[0] for r in c.fetchall()]
    state.commit()
    return sorted({k for k in [*keys, *cited] if LAW.match(k)})


# the official prints (Government Printer, Parliament): the only source files the public library shows. The app's
# rule is the same (app/packages/etl_db/src/corpus.ts, OFFICIAL)
OFFICIAL_SQL = (r"key ~ '^(act|law|cap|cap1956|amendment):|^constitution' AND source_key LIKE '%.pdf'"
                r" AND source_url ~ '^https?://(www\.)?(parliament\.lk|documents\.gov\.lk)/'")   # laws only, no gazettes


def sync_library_pdfs(state, s3=None):
    """Copy the official PDFs the public library shows into their own public bucket (LIBRARY_PDF_BUCKET, served by
    Cloudflare at files.hulft.app; public-law #99), under the same key, so nothing else in R2 is reachable. Only the
    ones it lacks; R2 -> memory -> R2, nothing on disk. Unset, nothing is done; a failure is reported, never fatal."""
    pub = os.environ.get("LIBRARY_PDF_BUCKET")
    if not pub:
        return "not configured"
    with state.cursor() as c:
        c.execute(f"SELECT DISTINCT source_key FROM kb.docs WHERE {OFFICIAL_SQL}")
        want = {r[0] for r in c.fetchall()}
    state.commit()
    try:
        if s3 is None:
            s3, src = B.r2()
        else:
            src = os.environ["R2_BUCKET"]
        have = set()
        for page in s3.get_paginator("list_objects_v2").paginate(Bucket=pub):
            have.update(o["Key"] for o in page.get("Contents", []))
        todo = sorted(want - have)
        for k in todo:
            body = s3.get_object(Bucket=src, Key=k)["Body"].read()
            s3.put_object(Bucket=pub, Key=k, Body=body, ContentType="application/pdf",
                          CacheControl="public, max-age=31536000, immutable")   # content-hash names never change
        return {"official": len(want), "copied": len(todo)}
    except Exception as e:   # noqa: BLE001 (reported in the run's output; the next run copies what is missing)
        return f"failed: {e}"


def tell_library(state, keys):
    """POST the release's laws to each site's /api/webhooks/library (public-law #99): their pages and the library's
    lists are rebuilt on their next visit. LIBRARY_REVALIDATE_URLS (comma-separated: hulft.app, staging.hulft.app)
    and LIBRARY_REVALIDATE_SECRET (LIBRARY_VERCEL_BYPASS for staging); unset, nothing is sent. A failed call is reported, never fatal: every page also
    expires within a week."""
    urls = [u for u in os.environ.get("LIBRARY_REVALIDATE_URLS", "").split(",") if u.strip()]
    secret = os.environ.get("LIBRARY_REVALIDATE_SECRET", "")
    if not urls or not secret:
        return "not configured"
    try:
        laws = library_keys(state, keys)
    except Exception as e:   # noqa: BLE001 (the release is in; pages expire within a week anyway)
        return f"failed: {e}"
    body = json.dumps({"keys": laws}).encode()
    res = {}
    for u in urls:
        # staging sits behind Vercel's Deployment Protection: its Protection Bypass for Automation secret
        # (x-vercel-protection-bypass, vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection)
        bypass = os.environ.get("LIBRARY_VERCEL_BYPASS")
        req = urllib.request.Request(u.strip(), data=body, method="POST", headers={
            "authorization": f"Bearer {secret}", "content-type": "application/json",
            **({"x-vercel-protection-bypass": bypass} if bypass else {})})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                res[u.strip()] = json.loads(r.read()).get("revalidated")
        except Exception as e:   # noqa: BLE001 (reported in the run's output, the release stays in)
            res[u.strip()] = f"failed: {e}"
    return {"laws": len(laws), "sites": res}


def db_mb(state):
    with state.cursor() as c:
        c.execute("SELECT pg_database_size(current_database()) / 1048576")
        mb = c.fetchone()[0]
    state.commit()
    return mb


def cleanup(state, schemas=("public", "kb")):
    """VACUUM FULL every table in `schemas` -> (MB before, MB after). An UPDATE or DELETE leaves the old row's
    space in the file, so a relink or republish grows the files until they are rewritten; Neon Free counts that
    space against its 1 GB (2026-11-18: 843 -> 532 MB by hand). Smallest table first, so the space each gives back
    is free for the larger copies; a table is locked while it is rewritten (seconds each)."""
    before = db_mb(state)
    with state.cursor() as c:
        c.execute("""SELECT format('%I.%I', schemaname, relname) FROM pg_stat_user_tables
                     WHERE schemaname = ANY(%s) ORDER BY pg_total_relation_size(relid)""", (list(schemas),))
        tables = [r[0] for r in c.fetchall()]
    state.commit()
    state.autocommit = True   # VACUUM cannot run inside a transaction (so never on a connection held in `with`)
    with state.cursor() as c:
        for t in tables:
            c.execute(f"VACUUM FULL {t}")
    return before, db_mb(state)


# -- embed --------------------------------------------------------------------------------------------------------------
# Into the live collection `chunks` (decision 2026-11-07: no new collection), same schema (etl.embed.SCHEMA, Int64 id).
# A v2 chunk's vector id is vid(uuid): 48 bits of the uuid plus 2**50, so it never meets v1's ids (under 10**8) and the
# app maps a hit back with the same function. v1's rows stay until the app reads v2 (`--prune-v1` deletes them then).
# Every text is embedded again (bge-m3 on ada's GPU with EMBED_LOCAL=1, decision 2026-11-07): no copy by hash.

V2_BASE = 1 << 50


def vid(u):
    """uuid (str) -> the chunk's Int64 id in Zilliz."""
    import uuid
    return V2_BASE + (uuid.UUID(u).int >> 80)


def embed_texts(state, since=None):
    """([{id, text, hash, doc_key, kind, label, year}] for every chunk of 40+ chars, the text sent as v1 sends it
    ("title › breadcrumb" + the chunk), read from the R2 parts; {every chunk id read}). With `since`, only the
    documents published after it: the others' chunks are what the last embed sent (#85: every embed read all
    12,275 documents' parts, ~7 minutes, after a publish that changed none of them)."""
    from etl import embed as E
    out = []
    with state.cursor() as cur:
        cur.execute("SELECT to_regclass('kb.docs') IS NOT NULL")
        docs = []
        if cur.fetchone()[0]:   # what the app sees: kb.docs, filled by publish
            cur.execute("SELECT key, kind, title, year, parts FROM kb.docs WHERE %s::timestamptz IS NULL OR published_at > %s",
                        (since, since))
            docs = cur.fetchall()
    state.commit()
    # Parts are read on 16 threads (one after another took 24 minutes for 7,715 docs, 2026-11-08).
    from concurrent.futures import ThreadPoolExecutor
    B.r2()  # one client, made before the threads share it
    keys = [p for d in docs for p in d[4] or []]
    with ThreadPoolExecutor(16) as pool:
        got = dict(zip(keys, pool.map(B.get_json, keys)))
    seen = set()
    for key, kind, title, year, parts in docs:
        for p in parts or []:
            for c in got[p]["chunks"]:
                seen.add(vid(c["id"]))
                if len(c["text"].strip()) < E.MIN:
                    continue
                t = " › ".join(x for x in (title or key, c.get("crumb")) if x) + "\n\n" + c["text"]
                out.append({"id": vid(c["id"]), "text": t[:65000], "hash": hashlib.sha1(t.encode()).hexdigest(),
                            "doc_key": key, "kind": kind, "label": c.get("label"), "year": year})
    ids = [r["id"] for r in out]
    assert len(ids) == len(set(ids)), "two chunks share a vector id"
    return out, seen


def stored_v2(E, lo=V2_BASE, hi=V2_BASE + (1 << 48)):
    """{id: hash} for every v2 entity: id ranges, halved while a range comes back full (a query returns <= 16,384)."""
    got = E.zilliz("entities/query", {"collectionName": E.COLL, "filter": f"id >= {lo} and id < {hi}",
                                      "outputFields": ["id", "hash"], "limit": 16384})
    if len(got) < 16384:
        return {g["id"]: g["hash"] for g in got}
    mid = (lo + hi) // 2
    return {**stored_v2(E, lo, mid), **stored_v2(E, mid, hi)}


def embed(state, apply=False, prune_v1=False):
    """-> counts; with apply, upserts changed chunks and deletes gone v2 ids (and, with prune_v1, every v1 id)."""
    from etl import embed as E
    with state.cursor() as cur:   # kb's version = the published fingerprints (publish writes both in one transaction)
        cur.execute("SELECT key, fingerprint FROM published")
        kb = _hash(dict(cur.fetchall()))
        last = mark(cur, "embedded")
        cur.execute("SELECT at FROM marks WHERE name = 'embedded'")   # when the last embed finished
        since = (cur.fetchone() or [None])[0]
        cur.execute("SELECT id FROM kb.chunks")                       # ids only (8 bytes each), no text
        live = {r[0] for r in cur.fetchall()}
    state.commit()
    if kb == last and not prune_v1:
        return {"skipped": "kb unchanged since the last embed"}
    rows, seen = embed_texts(state, None if prune_v1 else since)
    have = stored_v2(E)
    ids = {r["id"] for r in rows}
    todo = [r for r in rows if have.get(r["id"]) != r["hash"]]
    # gone: no longer a chunk in kb, or a chunk read now that is too short to embed
    gone = [i for i in have if i not in live or (i in seen and i not in ids)]
    out = {"chunks_read": len(seen), "chunks": len(rows), "in_index": len(have),
           "to_upsert": len(todo), "to_delete": len(gone)}
    if prune_v1:
        out["v1_to_delete"] = E.zilliz("entities/query", {"collectionName": E.COLL, "filter": f"id < {V2_BASE}",
                                                          "outputFields": ["count(*)"]})[0]["count(*)"]
    if not apply:
        return out
    batches = [[]]
    for r in todo:
        if len(batches[-1]) == E.BATCH or sum(len(x["text"]) for x in batches[-1]) + len(r["text"]) > E.CHARS:
            batches.append([])
        batches[-1].append(r)
    for n, b in enumerate(x for x in batches if x):
        vec = E.embed([r["text"] for r in b])
        E.zilliz("entities/upsert", {"collectionName": E.COLL, "data": [{**r, "vec": v} for r, v in zip(b, vec)]})
        if n % 50 == 0:
            print(f"embed {n * E.BATCH}/{len(todo)}", flush=True)
    for i in range(0, len(gone), 1000):
        E.zilliz("entities/delete", {"collectionName": E.COLL, "filter": f"id in {gone[i:i + 1000]}"})
    if prune_v1:
        E.zilliz("entities/delete", {"collectionName": E.COLL, "filter": f"id < {V2_BASE}"})
    # a fresh connection: a full embed leaves this one idle for hours, and Neon closes it (2026-11-08: 3 h of bge-m3,
    # then "SSL connection has been closed" on the mark)
    import psycopg2
    with psycopg2.connect(os.environ["V2_DATABASE_URL"]) as db, db.cursor() as cur:
        mark(cur, "embedded", kb)
    return out
