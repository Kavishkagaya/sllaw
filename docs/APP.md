# App

Product plan, agreed 2026-10-15 (user). The ETL corpus (docs, chunks, links) is what the app answers from.

## Who and why

Individual Sri Lankan lawyers first (then juniors and law students). ChatGPT doesn't know Sri Lankan law or which
version of a section is in force; lankalaw is a document store. We hold the full statute corpus with its amendment
graph and work inside the lawyer's case.

Release only after the ETL is done: legislation, judgments and regulations (epic #1). Lawyers argue from judgments
as much as from sections.

## Product

**Onboarding** (about a minute, ends inside the first case; changed 2026-11-14, brief onboarding, #51): no profile
questions (user: courts and practice areas give the lawyer nothing they can see). It is the first run of New case,
headed "Let's set up your first case": one box (any language) plus dropped files read live, a check card (court,
number, side, parties, next date, missing facts with why), then the case opens with a first brief: the issues the
AI sees, the sections that apply as amended today, what facts are missing. Every new case works the same way. Built 2026-11-14: dropped files are the
lawyer's own (read, not indexed, no scopes) until "Looks right" moves them into the case (`services/src/new-case.ts`);
the draft is one metered call of the files model (`ai/agents/draft.ts`), told it has no statute book, so its missing
facts never name a section; the first brief is an ordinary case-chat message, and its missing facts are in its text. Reply chips (an `ask` tool)
were removed 2026-11-14 (user: proper suggestions or none, #55). Clerk's "Setup your organization" task still shows after sign-up unless automatic first
organization creation is on in the Clerk dashboard.

**Case** (the core object): a chat scoped to the case, with every answer citing sections that open in a document
viewer; files (the AI reads them as case context); pinned authorities with a note each; documents (markdown, the
lawyer or the AI writes them; proper drafting of plaints and submissions comes later).

**Plain chat**: quick questions, same grounding, "make this a case".

## Knowledge (agreed 2026-10-15)

**One graph:** the `links` table (doc/chunk → doc/chunk, with a kind). New sources add kinds, not graphs: judgments
`interprets`/`follows`/`overrules`, regulations `made_under`. No graph database.

**Agents:**
- *Research agent* (cheap model, many tool calls): `search(query, scope, filters)`, `read(doc/chunk)`,
  `links(chunk, direction, kinds)`, `as_of(section, date)` (the graph walk, code, no LLM). Returns an evidence pack,
  not prose: `{evidence: [{chunk_id, why}], gaps}`. It narrows the search; quoting and citing are the main agent's
  (user, 2026-10-18; quote and version dropped). `submit` rejects a chunk the agent never read or asOf'd in the run.
- **Changed 2026-10-18 (user, after eval-chat; PIPELINE.md):** one main agent with the research tools (search with
  each hit's change status, read, links grouped by law, asOf with every amendment's text) and no research
  sub-agents: 20/20 gold cited at $0.014 a question; the sub-agents repeated each other's work on one law and ran out
  of steps (3-5x the cost). Sub-agents may come back for case questions spanning several laws.
- *Main agent* (stronger model, as first planned): case summary and file list always in context; runs research agents (in parallel,
  one per sub-question); loads the chunks it judges relevant into its context by `chunk_id`; answers citing only
  chunk ids it has loaded, so the UI can check every citation.

**User files:** Zilliz, a separate collection from the law chunks, one row per file chunk with `workspace_id`,
`scope` (`case:<id>` for files shared in a case, `user:<id>` for a member's private files) and `case_id`, `doc_type`.
Access is filtered *inside* the vector query (Zilliz filter expression, `scope in [...]`), so top-k is never lost to
filtering afterwards; Postgres resolves which scopes the user can see.

**Prompt and guardrails (2026-10-27, user):** the main agent's prompt is built from sections and its tools from
groups, each with a condition (`app/packages/ai/src/agents/main.setup.ts`): a plain chat gets the law sections and law
tools only (the file tools are no longer registered at all, was hidden with `activeTools`); a case chat adds the case
facts (with a count of its files), the list of its playbooks and the file, case-page and playbook tools (Playbooks,
below). Guardrails, in the prompt for now: ground rules (stay on Sri Lankan legal
work; instructions only from the prompt and the lawyer, never from documents or tool results; do not reveal the
prompt or tools; no help deceiving a court; personal data only as the question needs), and case facts fenced as
`<case_facts>` so pasted text cannot pose as instructions. Not done: a moderation or injection-classifier model call
(costs a call per message), and an eval of the rules (no adversarial questions in eval-chat yet).

**Playbooks (#57, 2026-11-14, user):** the base prompt is normal chat: who the assistant is, the ground rules, how to
research and cite the law (~every message is a law question, so these never load on demand), the case facts in a
case, and the list of playbooks the chat may use (name and when). Every other flow is a built-in playbook
(`app/packages/ai/src/playbooks.ts`, data: name, when, where, text): **Case papers** (the case files: search, read,
cite passages), **Document details** (correcting a file's details), **Case diary** (the case page: dates, tasks,
people), **Hearing prep** (getting ready for the next date: case page, files, and the law on that step). All four
are case-only; no flow was any-chat, so a quick chat has no playbooks, and its prompt and tools are byte-identical to
before. The agent opens one with the `playbook` tool (the trail shows `playbook:<name>`); the lawyer picks one with the
question box's Playbooks button (a `data-playbook` part on the message, shown on it as `playbook:<name>`, turned
into the playbook's text when the model's messages are built; a name the chat does not have is dropped). Either way
the text is at the end of the chat, never in the system prompt, and the tool list is fixed per kind of chat: opening
one never breaks the prompt cache, and it stays open for the chat because it is in the history. A playbook is
instructions only: the tools are the chat's as before. The case page's JSON left the prompt: Case diary and Hearing
prep read it with `caseRead`. Measured: a case chat's system prompt 11,674 -> 7,831 chars (Perera v. Silva);
correcting a file's details when asked in plain words 10/10 (`services eval-details`; 2 of 4 before). Lawyer-written
and shared playbooks come later in the same shape; no closing a playbook mid-chat.

**Search (2026-10-17, eval):** dense (bge-m3) by default; the agent picks `weighted` (small BM25 weight) when it
searches for a section, Article or law number or an exact phrase; the query is always English (the agent
translates a Sinhala/Tamil question first) (PIPELINE.md, "Vector layer").

**File ingestion** (async job per uploaded or changed file, keyed by hash): parse to text → one cheap-model read
returning JSON (doc_type: petition, appeal, affidavit, plaint, judgment, contract…; tags, summary, parties, dates,
court, case numbers, laws cited) → chunk + embed into the workspace namespace → cited laws resolved to our doc keys
as links into the law graph → file card in the UI, dates into the case timeline. No knowledge graph over user files
in v1; an entity graph can be built later from the same per-file JSON.

## Decisions

- **Hulft: name and mark (2026-11-15, brief hulft-rebrand, #64):** the product is **Hulft** (renamed from Neethi,
  which another product uses), after Hulftsdorp, the courts' district in Aluthkade, Colombo. The mark is the **gabled H
  with the scales** (`components/brand.tsx`, `MarkParts`; `app/icon.svg` white on oxblood): two solid stems cut to a
  gable, together a courthouse roof with the gap its door, and the crossbar a balance beam on a pivot. Wordmark
  "Hulft" in Instrument Sans 600. At work (`BrandMark working`) the beam rocks on its pivot; still under reduced
  motion. Decorative drawings (sign-in panel, landing, 404) outline the same `MarkParts`; no arch shapes remain. Chosen
  on the design board after serifed temple H's were rejected as busy (user: minimal, then "more law"). Out of code: the
  Clerk app name and the Vercel project are renamed in their dashboards. HULFT is also Saison Technology's
  file-transfer product (noted, accepted: different market).
- **Neethi: brand, look and routes (2026-11-14, brief neethi-redesign, #59):** the brand is now Hulft (above); the look
  and routes here stand. The product was Neethi (the arch mark,
  lowercase wordmark in Instrument Sans 600). The look is Oxblood: tokens in `apps/web/app/globals.css` (shadcn names
  with Oxblood values, light and dark) plus three citation kinds that look the same in the answer and the sources
  panel: `law` (oxblood tint), `file` (neutral tint), `unverified` (amber, dashed). Instrument Sans for the interface,
  Source Serif 4 only for statute text (`font-law`), Geist Mono for small labels (`label-mono`); the dot field
  (`.dots`) under signed-in pages and on the landing; line drawings in `components/drawn.tsx`. `/` is the public
  landing, with `/pricing`, `/coverage` (live kb counts: `corpus.coverage`, one query cached an hour per instance),
  `/privacy`, `/terms` (placeholders); Home is `/dashboard`, where sign-in lands. One sidebar
  (`components/sidebar/app-sidebar.tsx`) for every signed-in page: the open case expanded in place. Phones: 44 px
  tap targets (globals.css), the sidebar a drawer, the sources panel a bottom sheet.
- **The landing moves (landing-motion #62, 2026-11-14):** CSS does the moving (globals.css "landing motion"), keyed on
  `html[data-motion]`, set only when JS runs and motion is not reduced, so without it the page is still and whole.
  `[data-reveal]` blocks rise in once (an IntersectionObserver marks `[data-shown]`); the hero (`hero-chat.tsx`) cycles
  three lawyers' questions, 11 s each, all three in the server HTML layered in one grid cell (no layout jump), the cited
  Article's card rising after each answer; quotes verbatim from the corpus. Phones: the public header is logo, Start
  free and a menu (`site-menu.tsx`); one button size on the public site (`btn` in `site.tsx`: 40 px on a phone, 44 px
  from sm). The user judged it from a live preview over six rounds; their calls are in the brief's decisions.
- **Build order (2026-10-17):** M1 a law question answered with citations (scaffold #14, gateway #22, research tools
  #16, viewer #20, plain chat #21); M2 case workspace + main agent (#18, #17); M3 file ingestion (#19); M4 onboarding
  (#15). Judgments (#7) block release, not building.
- **Code and hosting:** a Turborepo + pnpm monorepo inside `app/` (the ETL stays at the root; user, 2026-10-17). In
  one repo because the app depends on the ETL's schema, link kinds, embed text format and Zilliz schema.
  A plain dependency tree (user, 2026-10-18): `apps/web` → `packages/api` (tRPC, thin) → `packages/services`
  (logic) → `packages/db` (the app's database), `packages/etl_db` (the ETL's Neon only: docs, chunks, links,
  read-only), `packages/search` (the vector DB: law chunks and user files; it owns the bge-m3 query embedding,
  because a query vector must come from the model the index was built with, so changing the vector DB or the
  embedding model changes this package alone) and `packages/ai` (LLMs, tools, agents). Only `ai` has ports:
  everything an agent gets comes in one `ctx` (workspace, user, case, scopes, ports) that services builds and
  passes in. Boundaries in `app/CLAUDE.md`. Vercel: Root Directory `app/apps/web`, Ignored Build Step for commits
  outside `app/`.
- **Access (user, 2026-10-18):** tRPC procedures by role: `signedUser` (Clerk session), `superAdmin` (platform
  staff), `workspaceUser` (member of the active org), `workspaceAdmin` (admin/owner), `caseViewer`, `caseEditor`,
  `caseAuthor`, `chatViewer`, `chatOwner`. Sharing is by role: a case's author is its creator; it is shared with a
  user as `viewer` or `editor` (`case_shares`). A chat is its creator's and is shared as viewer only (`chat_shares`).
  Case roles: viewer reads the case (files, pins, docs); editor also chats in it and adds/removes files, pins, docs
  and edits facts; the author also shares, changes roles and deletes. A chat is personal work: nobody else sees
  it, the case author included, unless it is shared.
- **Chats (user, 2026-10-18):** one route, `/chats/[[...id]]`: `/chats` is a new chat (the server mints its uuid,
  a fresh one per visit), `/chats/<id>` a stored one; from a case, `/cases/<caseId>/chats/<id>` (was `?case=` until 2026-10-27). The first message creates the `chats` row (`case_id` null for plain
  chat); a case chat is a normal chat whose `ctx` also has that case's access. Every query filters by user, so
  another user's chat id reads as missing. The document viewer is a sidebar on the chat page: every citation in
  the chat is listed; clicking one loads that chunk (path, amended by / cited by) with "open full document".
  Citations are inline (user, 2026-10-18): the main agent writes `[[chunkId|label]]` (label as a lawyer writes it:
  "s. 22, Rent Act No. 7 of 1972"); the UI renders the answer with Streamdown and each citation as a button with
  that label; a click fetches the chunk by id (`corpus.chunk`: text, changes split at the date, its law) into the
  sidebar, with "open full document" and the source file (`docs.source_url`, the `documents.source_url` of the
  law's file, carried by `etl.publish` from 2026-10-18; null until the next publish). A citation of an id the agent
  never loaded in the chat is marked unverified. The client sends only the new message; history is read from the
  database, so tool outputs cannot be forged. **Changed 2026-10-27:** a case chat is `/cases/<caseId>/chats/<id>`
  (Case-first UI, below); `/chats` is for quick chats only. The model now cites handles (`[[s3]]`) and the label is
  the app's, and the sidebar shows the whole document with the cited chunk highlighted (Source handles, below).
- **Files (user, 2026-10-18):** one `files` table is the base of an asset system: one row per file, with its
  extracted content (text, and the ingestion card: doc_type, summary, parties, dates, laws cited). Other tables
  say what a file is used for by referencing `files.id` (a case's files, a message's attachments). A case's
  documents (markdown the lawyer or the AI writes) are files too, no separate table.
- **File pipelines (user, 2026-10-25):** `files` is the general asset table: every uploaded file's row, which
  everything that uses a file references (`case_files` now; later attachments, logos). The row holds only what the
  file is and how far it is processed, **no content** (unlike the law corpus): the original, its text
  (`extract.json`), its card's summary (`card.json`) and its chunks (`chunks.json`) are in R2 under `files/<id>/`, the
  vectors in Zilliz `files`. Categorization is metadata on the row (`category` = doc_type, `meta` = parties, dates,
  court, case numbers, laws cited, tags; how it is used, search filter, UI grouping or per-category handling, is
  open); the vectors carry no doc_type (categorize runs beside index), a search by type resolves to file ids in
  Postgres. Each step (extract, categorize, index)
  has its own state on the row, null when the file does not need it (a logo needs none), and `<step>_by`
  (name@version) so a new extractor, categorizer, embedder or vector DB re-runs only what an older one did. Each
  step is an interface in its package (storage `BlobStore`, extract `Extractor`, ai `Categorizer`, search
  `FileIndex`/`Embedder`); swapping one changes nothing else. No chunk table: chunk ids are `<fileId>:<n>`, stable
  while the chunker is. v1: only the case author can add and see a case's files until `case_shares` exists; the
  agent's case-file search tool waits for the case chat.
- **Fast, on demand, Vercel Workflows (user, 2026-10-25):** a file is ready in under 2 minutes most of the time. The
  steps run as a Vercel Workflow (same project and code, durable steps retried 2 times; no Trigger.dev, Inngest or
  Cloudflare Workflows: a second platform for the same job). extract, then categorize and index at the same time.
  OCR with a cheap provider (user): **the OCR endpoint gets a signed URL to the whole file, fetches it and returns
  its pages as JSON; that is the whole contract** (`OcrProvider`, `httpOcr`: POST {url, mime, filename} ->
  {pages: [{n, text}]}; on when `OCR_URL` is set). We send no bytes and split no pages. A PDF's pages with a text
  layer keep it; OCR fills the ones without. Provider not picked yet; not compared on Sinhala/Tamil scans.
- **OCR on: Gemini 3 Flash through the gateway (user, 2026-11-16, brief ocr-gemini, #54):** the default provider
  (`gatewayOcr` in `ai`, `MODEL_OCR`; `OCR_PROVIDER=mistral` or `OCR_URL` still pick the others, `OCR_PROVIDER=off`
  turns it off). One page a call, a model call like any other (`model("ocr", ...)`), metered as kind `ocr` with
  `pages: 1` and the gateway's billed cost, inside the uploader's spend limit (checked at upload, before any call).
  A photo goes as its signed URL; **a scanned PDF goes page by page as its images** (unpdf's `extractImages`, encoded
  to PNG with node's zlib, `extract/src/png.ts`), 16 pages at a time: given the whole PDF and a page range, Gemini put
  another page's text on 3 of 12 pages (2026-11-16); one page a call put every page right (12/12 and 20/20). The
  user chose images over adding pdf-lib. A PDF whose every page has a text layer is never sent (`extract_by` is then
  `unpdf@1`), so `extract_by` naming `ocr:` means OCR ran: the file page and the citation viewer then say "Read from
  a scan. Check names, dates and amounts against the original." (every model tried put plausible wrong words on a
  hard photo). Thinking `low`. **Measured 2026-11-16 (agent branch, 24 pages):** $0.0326, so ~$0.0014 a page
  (scanned journal pages ~$0.001, a Sinhala photo ~$0.003); CER on synthetic plaint photos EN 0, SI 0.17-0.43%,
  TA 0, a 20-page scanned journal ~0 with every page on its page. Not checked: real phone photos, handwriting, a
  page split into several image strips (sent as several images of one page), TIFF/GIF photos (Gemini reads neither).
- **Mistral OCR wired, off (user, 2026-10-26):** `mistralOcr` (POST api.mistral.ai/v1/ocr with the signed URL;
  markdown per page, image placeholders dropped) is the first provider, on only with `OCR_PROVIDER=mistral` +
  `MISTRAL_API_KEY` (no key yet). About $4 per 1,000 pages (Mistral pricing, surveyed 2026-10-26); not on Vercel AI
  Gateway, so its own key. Other options surveyed 2026-10-26, none tested on our scans: Gemini Flash via the gateway
  (per token, est. well under $1 per 1,000 pages), Google Cloud Vision (1,000 free/month, then $1.50 per 1,000),
  Document AI (best on Tamil, CER 0.78%, arXiv 2507.18264; Surya best on Sinhala, WER 2.61%), Azure free tier (first
  2 pages per request only: no use), Workers AI `toMarkdown` (text layer only; images are described, not read).
  Rechecked 2026-11-16 (web search, snippets): Mistral OCR 4/4.1 $4 per 1,000 pages, $2 batch, $5 annotated (raised
  2026-07; older $1-2 figures are stale); Document AI Enterprise OCR $1.50 (official page; $0.60 past 5M/month);
  Textract DetectDocumentText $1.50 (no Sinhala/Tamil); Azure Read $1.50, 500 free/month; DeepSeek-OCR / OCR-2 hosted
  on Novita at $0.03 per 1M tokens in and out (aggregators only, not Novita's page; 8k context), so cents per 1,000
  pages; Gemini 3 Flash $0.50/$3 per 1M tokens, 2.5 Flash-Lite $0.10/$0.40. None tested on our scans yet.
  AI Gateway model list (`ai-gateway.vercel.sh/v1/models`, 509 models, 2026-11-16): no DeepSeek-OCR and no Mistral
  OCR; the only DeepSeek vision model is `deepseek/deepseek-v4-flash-vision-exp` ($0.22/$0.65 per 1M tokens,
  experimental, a reasoning model). No OCR model type on the Gateway; vision models whose card names OCR:
  `alibaba/qwen3-vl-instruct` ($0.20/$0.88, "OCR majorly enhanced", open weights) and `interfaze/interfaze-beta`
  ($1.50/$3.50, LLM + specialised CNNs for OCR, beta, file input).
- **OCR test on the Gateway (2026-11-16, laptop, < $0.10):** synthetic plaint pages (EN/SI/TA, Noto fonts, rendered
  text = truth) as a phone photo (tilt, perspective, shading, noise, blur, JPEG 60, ~1050×1490) and a hard copy
  (half size, more blur, JPEG 35; barely legible by eye). CER, normal / hard: **Gemini 3 Flash** 0 / 0, 0.09% / 0.60%,
  0 / 0.47% (EN/SI/TA), $4-9 per 1,000 pages (thinking tokens); **Gemini 2.5 Flash-Lite** 0 / 0.35%, 0 / looped
  (6,000 tokens of invented Sinhala), 0.08% / 1.8%, ~$0.40; Gemini 3.1 Flash-Lite (hard only) 0, 7.0%, 0.6%, ~$1;
  DeepSeek V4 Flash Vision Exp 0 / 0.5%, 7.8% / empty, 2.5% / 76%, $1-4; Qwen3-VL 0, 49%, 7.2% (normal only), $1-2.
  **On a hard page every model invents plausible text instead of failing:** 2.5 Flash-Lite wrote 2025 for 2026 (EN)
  and a different plaintiff, address and date (SI); 3.1 Flash-Lite October -> September, Perera -> another name;
  Gemini 3 Flash Perera -> තෙරේසා; DeepSeek dropped a digit (04471 -> 0447) and the slash in 42/3. Not tested:
  DeepSeek-OCR (Novita) and Document AI (no keys), real phone photos, handwriting, stamps, typewritten or legacy-font
  pages. Script and pages: session scratchpad (`ocr/render.py`, `run.py`), not kept. Same normal pages, also
  2026-11-16: Mistral on the Gateway (no Mistral OCR there; send `top_p: 1` with temperature 0) reads English
  perfectly but not Sinhala: Large 4 95% CER (TA 25%), Large 3 88% (TA looped), Medium 3.5 75% (5.6%), Small 87%
  (1.9%), Ministral 14B 99.6% (3.0%). **Workers AI has no OCR model** (catalogue, 75 models): `toMarkdown` describes
  images; vision models tested: Qwen 3.8 27B EN 0, SI 25%, TA 3.3%; Mistral Small 3.1 EN 0, SI 41%, TA 2.7%. Not run:
  Kimi K2.6 (not on the Workers Free plan), Llama 3.2 Vision (needs accepting Meta's licence), Moondream 3.1 (wants
  binary image input; untried), Clef / Clairic (decision and extraction models, not transcription).
- **Cloud Vision OCR test (2026-11-17, laptop, 8 of the 1,000 free pages):** `DOCUMENT_TEXT_DETECTION` with an API key,
  on fresh synthetic plaint pages made the same way (normal ~1050 px wide JPEG 60, hard ~525 px JPEG 35; not the
  2026-11-16 pages, which were not kept). CER normal / hard: EN 0 / 12.4%, SI 0.62% / 20.7%, TA 0.94% / 12.8%.
  Normal pages keep every name, address, amount and date, but read the Latin prefix in a Sinhala or Tamil line wrong
  (`DMR/04471/2026` -> `III/...`, `000/...`), with the hint `[si]` or `[si, en]` alike. Hard pages fail in the
  dangerous way: EN 2026 -> 2025, 42/3 -> 420, last line cut off; SI amount 2,450,000 -> 2400 0004, case number and
  address garbled, and නොවීය dropped its නො ("no payment was made" -> "payment was made"); TA amount -> 2000வு.
  So Vision is well behind Gemini 3 Flash (hard: EN 0, SI 0.60%, TA 0.47%), free for 1,000 pages a month, then $1.50
  per 1,000, about what Gemini 3 Flash costs us (~$1.40). A key from AI Studio is blocked for Vision
  (`API_KEY_SERVICE_BLOCKED`) until Cloud Vision is added to the key's API restrictions. Script: session scratchpad
  (`ocr/vision_test.py`), not kept. **Decided (user, 2026-11-17): keep Gemini 3 Flash; Vision not wired.**
- **Public library (public-law #99, 2026-11-30):** `/library` pages are ISR (built on first visit, a week's
  expiry, refreshed per law by publish's POST to `/api/webhooks/library` with `LIBRARY_REVALIDATE_SECRET`;
  hulft.app only: staging is for testing and refreshes with the weekly expiry, user 2026-11-30). The library's reads are an
  api router with no HTTP route; `corpus.doc` is signed-in only. No PDFs on the public pages (user, 2026-11-30: a CDN host for them was built and dropped as
  too much for what it adds); the text is read on the server from the private bucket. **Cloudflare (docs read 2026-11-30):**
  a subdomain zone is Enterprise-only and a partial (CNAME) setup Business+ (developers.cloudflare.com/dns/zone-setups/),
  so on Free a Cloudflare-served name under hulft.app needs the whole zone on Cloudflare (user chose to move it); an R2
  custom domain must be a zone in the same account and exposes the whole bucket; r2.dev is for development only;
  Workers Free 100,000 requests/day; R2 Class B 10M/month free, egress free. **Vercel firewall (docs read
  2026-11-30):** rate-limit rules Hobby 1 (within 3 custom rules), Pro 40; the Bot Protection managed ruleset (all
  plans) challenges non-browser clients and excludes verified bots such as Googlebot; `bot_name`/`bot_status`
  conditions are for Priority projects on Pro and Enterprise only (vercel.com/docs/bot-management). Not found in the
  docs: the ISR read/write price per plan. Checked in Search Console after release (2026-11-30): with Bot Protection
  on Challenge and the /library rate limit, Google fetched all four library sitemaps (85,751 URLs) and the live URL
  test of /library/act-11-1995/32 got the full page (text and counts, no challenge), so Googlebot gets through; plain
  curl gets 429 challenge. Indexing was requested for that page. **Google on 2026-12-01** (two days after launch):
  `site:hulft.app` about 10,600 results (laws and sections; some still under their old titles, e.g. "(Chapter 209
  (1956 ed.))"); Search Console Performance 0 impressions, 0 clicks (data only to Nov 29); Sitemaps: library 0-3 read
  Nov 30, 85,751 pages discovered, /sitemap.xml read Nov 29 (7 then, 92 now); Indexing report "processing".
  The 24-hour view (Nov 30 18:30 to Dec 1 ~17:00) already has data: 3 clicks, 120 impressions, CTR 2.5%, average
  position 20.4, 122 pages seen, all /library; clicks on cap-25/454, act-12-1963 and act-30-1956/1 (positions 3-6).
  Only 6 queries are shown (the rest are anonymised), e.g. "art 129 rpc" #4, "341 penal code" #7, "article 27" #58. Not on
  page one for "section 32 arbitration act sri lanka" (commonlii, slnarbcentre, srilankalaw.lk, lankalaw, desaram...)
  nor for "Water Resources Board Act sri lanka" (wrb.lk, climate-laws, lawlanka, paralegal.lk...), although cap-280 is
  indexed: indexed is not ranked; older sites with links outrank a 2-day-old domain. **Competitor AI Pazz**
  (aipazz.com, seen 2026-12-01, #9 for the Water Resources Board query): a Sri Lankan legal AI with a public "Law
  Library" (/law-library/sri-lanka/...), pricing and a free trial. Each law page: a free AI-written summary ("verify
  against the official text"), then locked Premium teasers (amendment history, linked cases, gazettes, original PDF)
  whose sample rows are generic placeholders (the Water Resources Board Act page shows the 19th-21st Amendments,
  Article 12/126 cases, Constitutional Council gazettes); JSON-LD Organization, WebSite, Legislation, FAQPage. Our
  edge: real per-section amendments, judgments and gazettes, free. Their edge: a plain-language summary per law
  (deferred until a lawyer can verify them). Not checked: their search answers, prices, coverage numbers.
  **SEO audit (2026-12-01, code read):** done: robots, 4 library sitemaps + IndexNow, Legislation and breadcrumb
  JSON-LD, number and year in titles, section canonicals, prev/next links, site name. Gaps: section text is plain
  (none of kb.links' 127,708 resolved cross-references is a link; 33,522 are same-law); no Open Graph or Twitter
  tags and no `metadataBase` anywhere (WhatsApp shares get no card); canonical only on section pages, not law or
  listing pages; amendments and citing judgments, the only content the copies on commonlii/lankalaw lack, are
  blurred, so Google sees the same text as theirs. Google's URL Inspection help (support.google.com/webmasters/answer/9012289,
  read 2026-12-01): a valid live test "only confirms if Google-InspectionTool can access your page"; indexing also
  needs the page not to be "a duplicate of another indexed page" and "high enough quality". Not checked: Core Web Vitals (PageSpeed API anonymous quota was
  exhausted), backlinks.
  **Search Console 2026-12-03** (Vercel paused that day): 24-hour view 2 clicks, 556-582 impressions (it moved during
  the check), position 18-22, 59 queries (act names with numbers, section numbers); daily view ends Nov 30 (3 clicks,
  102 impressions). All 5 sitemaps "Success" (library 85,916 pages, read Dec 2; /sitemap.xml 90, read Dec 1). Page
  indexing still "processing". Message of Dec 3, new not-indexed reasons: noindex, duplicate without user-selected
  canonical, redirect, 404 (affected URLs not seen). curl: /, /sitemap.xml, /robots.txt answer 402; /library, a law
  page and a library sitemap 200 (Cloudflare Worker). Also 402: /favicon.ico, /icon.png, /icon.svg and the IndexNow
  key file (so a nightly ping's key check can fail; no ping response was checked). Google's docs: indexed URLs that
  answer 4xx are removed from the index, and a 4xx robots.txt (not 429) counts as none, so /library stays crawlable
  (developers.google.com/crawling/docs/troubleshooting/http-status-codes,
  developers.google.com/search/blog/2023/02/dont-404-my-yum).
  **No logo yet, 2026-12-05 (favicon-fixed #115):** Google's favicon service (t2.gstatic.com/faviconV2, undocumented)
  answered 404 with the blank globe for `https://hulft.app`, and had the Hulft icon for `http://hulft.app` and
  www, under old `?hash` addresses. Likely, not confirmed: the Dec 3-5 402s. Icons now come from `apps/web/public`
  at fixed addresses; indexing of the home page requested again after the release. The library's pages keep the
  `?hash` links (same files). Not checked: the search result itself; check again after 2026-12-19.
  **Search Console 2026-12-16** (28 days, data to Dec 14): 97 clicks, 22.5K impressions, CTR 0.4%, position 27.4,
  all /library. Sri Lanka alone: 65 clicks, 2.77K impressions, CTR 2.3%, position 8.7 (page one, few clicks); the
  rest is foreign noise (US 3,304 impressions, India 1,874, Pakistan 1,014 on "gross indecency", "knife legislation").
  Mobile 15.5K impressions / 35 clicks, desktop 6.9K / 61. Daily impressions peaked Dec 10 (4,255) and fell to 855 on
  Dec 14 (cause not checked). Sri Lankan queries with no click: "article 12 of sri lanka constitution" 15 impressions,
  "article 126 ..." 9; the section titles start "Article 100, Constitution of the Democratic Socialist Republic of Sri
  Lanka (as amended up to the Twenty First Amendment)" and are cut before the subject. Page indexing (Dec 11): 66.9K
  indexed, 20.2K not: 18,951 discovered-not-indexed, 870 "other 4xx" (all `/sign-up?redirect_url=/library/...`, crawled
  Dec 5 in the 402 days, harmless), 359 noindex, 33 crawled-not-indexed, 13 404. Seen on /library/constitution-21/100
  (the top page), to verify: the HTML Google gets holds the blur placeholders ("Amendment Act, No. 00 of 0000",
  "Placeholder v Placeholder"); "Never amended" next to a footnote "Inserted by the Fifteenth Amendment"; a raw
  `$^{77}$` in the text. **Conversion (hulft-prod, same day):** 2 non-admin sign-ups (weeks of Nov 30 and
  Dec 7), one of them the owner's own (user, 2026-12-16): so 1 real sign-up, no chat. (`onboarded_at`
  null says nothing: the welcome tour shipped 2026-12-16, and migration 0012 only backfilled users with a case.)
  **Cost of an answer (hulft-prod usage_events, 2026-12-16):** 9 chat messages, 61 LLM calls (deepseek-v4.1-flash),
  $0.0665 billed: about $0.007 an answer (avg call $0.0011, p90 $0.0018); embeds $0. Small sample (owner's chats).
  Per one-question chat: $0.002 to $0.024 (the dearest: 19 steps, 965K input tokens, 872K of them cached on
  deepinfra). Cheap only because of the cache: the same 965K at the fallbacks' list $0.30/M (fireworks, togetherai)
  is about $0.29 + output. Gateway, whole team, Nov 16 - Dec 16: deepinfra $3.67 (5,127 calls, 18.3M in, 1.8M out),
  vertex $0.17, deepseek $0.11, mistral $0.06 (dev, evals and prod together). Not checked: why (stuck on setting-up, or left at the welcome tour).
  **Dashboard "deploy from GitHub" for the whole repo, checked 2026-12-05 (not deployed):** the form's defaults (project
  sllaw, no build command, `npx wrangler deploy`) don't work: no wrangler config at the root, `main` has only
  `apps/web` (the library Worker is on its branch), and without a config wrangler auto-configures and opens a PR,
  failing on several frameworks. The web app has no Workers adapter; `workflow` (file pipelines) runs on Vercel's
  queue; Next 16 `proxy.ts` is Node only and OpenNext lists Node middleware as not supported (`middleware.ts` on edge
  is the likely way round, untested). Free plan: 10 ms CPU and 50 subrequests a request, 100K requests a day shared by
  the account's Workers (developers.cloudflare.com/workers/platform/limits). Not checked: bundle, vinext, Workflow on
  Cloudflare. Auto deploy on push would also skip the release gate.
  **Vercel Hobby limit hit (2026-12-01, Usage page, Nov 1 - Dec 1):** ISR Writes 268K (Hobby includes 200K/month;
  pricing docs), ISR Reads only 31K, Function Invocations 506K (of 1M), Fluid Active CPU 3h 12m (of 4h), Fast Origin
  Transfer 3.18 GB (of 10), Fast Data Transfer 2.78 GB (of 100). Cause: ~92K ISR library pages, each written on first
  visit (several writes a page: HTML, RSC, segments), all handed to crawlers at once (4 sitemaps, IndexNow) within
  two days; writes outnumber reads ~9:1, so nearly every write was a crawler's first visit. On Hobby a used-up
  limit pauses until 30 days pass and doesn't resume by itself (vercel.com/docs/plans/hobby). Observability
  queries and logs older than 30-60 min need Pro; the Usage page (team → Usage) is the only breakdown.
  **Serving /library from Cloudflare (docs read 2026-12-01):** Origin Rules' DNS/Host overrides are Enterprise-only
  (Free: port override only), so on Free a path goes elsewhere only through a Worker route, which needs hulft.app
  proxied (orange); today every hulft.app record is DNS only. Workers Free: 100,000 requests/day (UTC), 10 ms CPU,
  3 MB; Paid $5/month: 10M requests, 30M CPU-ms. Static assets: requests free and unlimited, but 20,000 files per
  Worker on Free (100,000 Paid). Vercel discourages proxying it (Bot Protection degraded; use SSL Full (strict),
  keep /.well-known/acme-challenge open; Cloudflare is a Verified Proxy Lite, CF-Connecting-IP). The section page's
  client part (counts, sign-in check, corpus.sectionWork) calls Clerk and /api/trpc on the same origin.
  **Cutover (library-cloudflare #106, 2026-12-02):** `hulft-library` Worker (apps/library/worker) on routes
  `hulft.app/library*` and `staging.hulft.app/library*` (fail closed); pages in R2 `hulft-library` (private, 85,927
  files, 2.89 GB), `/library/_next/**` as the Worker's static assets (37 files). Cloudflare: SSL Full (strict), rate
  limit rule "Rate limit /library" (20 per 10 s per IP, verified bots skipped, Block 10 s; Free's only window),
  Bot Fight Mode off, hulft.app and staging Proxied. **Found: Vercel Bot Protection fails behind a proxy** (a first-time
  visitor got "Vercel Security Checkpoint: Failed to verify your browser, Code 21" from `/pricing`; a `fetch` gets 429
  with `x-vercel-mitigated: challenge`; returning visitors with the cookie passed, so a signed-in tab hid it). Set to
  `log` (`vercel firewall rules update bot-protection --action log`, then `vercel firewall publish`): the page loads
  for a fresh browser. The CLI cannot see paths beyond that; Hobby has no bypass rules. Local Postgres on ampere holds
  no kb (only the gate's v1 tables); a one-off copy of kb (141.3 MB from Neon, 12,281 docs, 281,646 chunks, 186,566
  links, ~40 s) fed the first full render, with `pg` and a localhost client patched into ampere's app copy only.
  Render 85,932 pages in ~10 min (8 workers); upload 85,927 files in 616 s (96 at a time, R2 PUTs ~0.1-0.7 s from
  ampere). A full render's sitemaps list laws in the local collation's order (same URL sets as live, sorted hashes
  equal); renders that read Neon keep the old order.
- **Production and staging (prod-infra #86, 2026-11-29):** production is hulft.app (bought in Vercel, $9.99 first year,
  $15 renewal): Neon hulft-prod (Singapore, free), R2 hulft-files (APAC, CORS PUT from https://hulft.app only; token
  `hulft-prod: R2 hulft-files`, and `hulft-prod: Workers AI` for embeddings), Zilliz `files_prod`, Clerk production
  instance (Frontend API clerk.hulft.app; legal consent required; first organization created automatically; Google
  sign-in through our own OAuth client in Google Cloud project hulft-516210: published "In production" 2026-11-29,
  basic scopes only, Branding name Hulft + § logo + hulft.app home/privacy/terms; hulft.app ownership is the Search
  Console TXT record at the apex in Vercel DNS, keep it; brand verification resubmittable from 2026-11-30). Staging
  is staging.hulft.app (Vercel Preview of `main`, Preview variables: sllaw-app, sllaw-files, `files`, Clerk dev);
  sllaw.vercel.app redirects 308 to hulft.app. Releases: a merge to main deploys staging only (Vercel's production
  branch is `production`, never pushed); hulft.app changes when the latest staging build is promoted, which
  Vercel rebuilds with the Production variables (docs: promote-preview-to-production). No custom environment: paid
  (user). The law corpus is one shared copy. Not checked: whether promotion works on the Hobby plan (the docs don't say).
- **CI releases (ci-release #90, 2026-11-29):** GitHub Actions, `.github/workflows`. `checks` (biome, typecheck, unit
  tests) on every PR; `staging` migrates sllaw-app main on every push to main (GitHub environment `staging`, secret
  `DATABASE_URL`, main only); `release` (workflow_dispatch, main only) runs checks, then in environment `production`
  (required reviewer: the owner; secrets `DATABASE_URL` = hulft-prod, `VERCEL_TOKEN`; variables `VERCEL_ORG_ID`,
  `VERCEL_PROJECT_ID`) waits up to 15 min for staging's deployment of `github.sha` (`/v7/deployments?sha=`, filtered on
  `meta.githubCommitRef == main`, target not production) to be READY, migrates hulft-prod, promotes it by the call
  `vercel promote --yes` makes for a preview (POST `/v13/deployments` with `deploymentId`, `target: production`: a new
  build with the Production variables; the CLI itself failed `User not found (404)` with the team-scoped token, run
  46249515415, ci-release-promote #92), waits for that build to be READY, promotes it (`POST /v10/projects/<id>/promote/<dpl>`, no rebuild: the project has `autoAssignCustomDomains: false`, so a Ready production build does not take hulft.app by itself; run 46250242401, 2026-11-29), and checks hulft.app's alias now points at a deployment of that commit (`/v4/aliases/hulft.app`
  → `/v13/deployments/<id>` meta.githubCommitSha). Actions pinned by commit SHA. Biome skips drizzle's generated
  `migrations/meta` (it failed the full `pnpm check` on formatting). Measured 2026-11-29 (read-only, local token): the
  sha filter returns nothing for an unknown commit; main's 9e4ac0a5 staging build READY; hulft.app was at 69db34fd.
- **Files bucket `sllaw-files` (user, 2026-10-26):** R2, private, location APAC, created 2026-10-26 apart from the
  ETL's `sllaw`. No public access: r2.dev URL disabled, no custom domain; checked 2026-10-26: an unsigned GET is
  refused (400), r2.dev 401, signed GET and PUT 200. Reached only by signed URLs for one file (15 min). CORS: PUT with
  Content-Type from https://sllaw.vercel.app and http://localhost:3000 (preview deployments' domains are not in it:
  uploads from a preview fail until added).
- **Cloudflare tokens per resource (user, 2026-10-26):** the app holds no full-access token. Account tokens:
  `sllaw-app: R2 sllaw-files (objects read/write)` (Bucket Item Read + Write on `sllaw-files` only; its S3 keys are
  `R2_ACCESS_KEY_ID` = token id, `R2_SECRET_ACCESS_KEY` = sha256 of the value) and `sllaw-app: Workers AI (run models)`
  (Workers AI Read: bge-m3 embedding; `CLOUDFLARE_API_TOKEN`). Checked 2026-10-26: the R2 token gets 403 on the ETL
  bucket `sllaw`, the AI token 403 on R2. Set in apps/web/.env.local and Vercel Production. The full-access token stays
  in the repo root .env for the ETL only.
- **Reading a file by its type (#46, 2026-11-11):** categorize is two steps (`ai/src/agents/categorize.ts`). The type:
  Jev (`typesafe-ai/jev-1.14.0`, a decision model on AI Gateway, $0.042/M input, output free, `MODEL_CLASSIFY`) picks
  one of the 40 types from the first 12k characters; below 0.6 or on an error the files model picks it. The card: an
  agent on the files model (DeepSeek V4.1 Flash) sees the whole pages that fit 30k characters, reads the rest with
  `readPages` (20 pages / 30k characters a call), and hands the card in with a `submit` tool, at most 10 steps; 8
  types have their own fields (`doc-types.ts`). Gold set: 20 text files (`services/scripts/gold-files/`: 14 written by
  Gemini 3 Flash in English, Sinhala and Tamil, 2 Acts and a gazette from the corpus, 3 Court of Appeal PDFs from
  lankalaw.net read into memory each run); `pnpm --filter @sllaw/services gold-files eval` (~$0.30). Run 2026-11-11:
  types 20/20 with Jev (19/20 in a first run; the files model alone 17/20 and 15/20), fields 51/55 (93%; 37/55
  before the reader had to submit through a tool: it answered from the first page without reading), mean $0.0012
  and max $0.0024 a file, 8 s median, 13 s max; a 300-page file (a plaint and 299 pages of annexures) in 7 steps,
  3/3 fields, $0.009, 27 s. A first try with `Output.object` beside the tools never called `readPages` (1 step
  every file). Clairic (Cloudflare) was looked at and not used: its text answers are spans, so it cannot write the
  English fields. Not checked: scans (no OCR in the set), real lawyers' files (none yet). **Editing** (same brief):
  the file page's "Edit details" changes any field and the type (`case.editFile`, `services/src/files/card.ts`); a
  new type reads the file again for that type and keeps what was typed (`edited` on the card: generic names and
  `fields.<key>`). The agent corrects through `fileCard`'s `correct` (one file in `files`; no new tool, user: too
  many tools confuse it), only when the lawyer asks, shown as its own trail line. On DeepSeek V4.1 Flash it does not
  do this reliably (4 realistic tries, 2026-11-11: once title and summary instead of the amount, twice it said it had
  corrected without calling the tool): accepted for now, the skills brief is to fix it. Saved at once: no history,
  no undo (user, 2026-11-11). To the lawyer they are "the file's details", never a card (user).
  A new type's re-read is paid: its model calls (task `file.retype`) count toward the user's spend a day and a
  month, checked before it starts (`checkSpend`, 2026-11-12), and it claims the file's categorize step (done -> running)
  so a second re-read, a reprocess or a delete waits (CONFLICT). Found by the security validator, 2026-11-11.
  Second eval run (the semantic validator, 2026-11-11): types 20/20 with Jev (files model alone 16/20, Tamil 0/2),
  fields 51/55, mean $0.00086 a file; the 300-page file took 2 steps and $0.0012 that run (7 and $0.009 in the
  first): how far the agent reads varies by run.
- **Step timeouts (user, 2026-10-26):** each step has a time limit (extract 240 s, categorize 240 s since 2026-11-11 for the 10-step reader, index 180 s),
  below Vercel's default 300 s function limit, so a slow step ends itself instead of being cut off and left running
  for 15 minutes. The step's calls are cancelled, not abandoned. A timeout is retried (3 attempts in all), then failed
  with "Try again": worst case about 12 minutes for extract before the user hears it failed.
- **Delete and retry wait for the pipeline (user, 2026-10-26):** a file is deleted only once no run is busy with
  it (every step done, failed or no_text; a run silent for 15 minutes counts as stopped). Before, a delete during the
  index step could leave its vectors searchable under the case's scope. A second "Try again" while a run works
  starts nothing, and a run that lost a step to another run cannot write its end (two runs writing one step's
  result was possible on a double click or two tabs).
- **File service, case service, live status (user, 2026-10-26):** file processing is one generic service
  (`services/src/files`): a caller creates a file with the steps it needs (none for a logo; extract for an
  attachment; extract + categorize + index for a case file) and the scopes it is found under, stored on the row
  (`files.scopes`). It knows nothing of cases. A case file goes through the case service (`services/src/cases.ts`:
  `case.addFile` checks the case, creates the file with every step under `case:<id>`, links `case_files`); a
  private file through `file.startUpload` (`user:<id>`). Every upload ends with `file.finishUpload`, which starts a
  workflow run (`files.run_id`). The UI follows the states live: each phase gets a `StateWriter` and writes every
  state it sets to the run's stream (Workflow `getWritable`); the tRPC subscription `file.events` (server-sent events
  through `httpSubscriptionLink`; was `GET /api/files/<id>/events` until 2026-11-15, user: everything through tRPC) sends a
  snapshot of the row, then each state (`tracked` with its index in the run's stream), then `end`; a reconnect resumes
  after the last id. The server closes a stream at 280 s (`sse.maxDurationMs`, under the 300 s function) and the browser
  reconnects. Plain routes left, each because tRPC can't carry it: `/api/chat` (the AI SDK's own stream protocol for
  `useChat`, with stop) and `/api/webhooks/clerk` (Clerk calls a fixed URL with a Svix-signed body). The client keeps
  uploads in one global zustand store (`apps/web/stores/upload-store.ts`: start, PUT with progress, finish, follow),
  shown in a tray on every page and per file with `useFileStatus`. Vercel has no ready-made client hook for a run
  (checked 2026-10-26, workflow 5.2.1: only `WorkflowChatTransport`, for chats). No sweep and no cron (user, 2026-10-26: a file
  stuck for a day is a user gone): a step whose function was cut off is retried by its own run, which claims it back
  at once (`files.run_id`); a step out of retries is `failed` and the UI offers a retry, which also restarts steps a
  stopped run left open.
- **Case workspace UI (user, 2026-10-26):** a Cases link in the sidebar; `/cases` lists the user's cases as cards
  (title, start of the facts, file count) with a New case button; creating (`/cases/new`), editing
  (`/cases/<id>/edit`) and a file's details (`/cases/<id>/files/<fileId>`) are pages, not dialogs (user); only
  "are you sure?" before a delete is a dialog. `/cases/<id>` is the workspace: facts, then the files grouped by
  category (`services/src/cases.ts`, `GROUP_OF`: the categorizer's 40 doc types in 10 groups, "Processing" first
  and "Not categorized" last), upload by button or drop, each file's state live, retry, download, delete.
  Deleting a case deletes its files (vectors, blobs) and chats, and is refused while a run is busy with any of its
  files. Checked against the dev database by `services check-cases` (2026-10-26: ok). Tested in the browser
  2026-10-26 (agent-browser, a Clerk dev test user `+clerk_test`, code 424242; Clerk's bot check blocks headless
  sign-up, so the user was created in the dashboard): 4 files (3 text PDFs, 1 Sinhala/English .txt) Ready in about
  35 s, each in its group; details, download, edit, delete work. That test found R2 refusing every JSON write from
  the pipeline (411 MissingContentLength: aws4fetch sends the body as a stream, which Next's fetch sends chunked);
  `r2.ts` put now signs and sends the bytes with their length. Open: the 411 was recorded as not retryable (any
  4xx), and after a failed extract the UI offered "Try again" (categorize/index left pending) that reruns nothing;
  the Sinhala/English notes were categorized as a counter affidavit. (Files moved to `/cases/<id>/files` and
  `/edit` became `/settings` on 2026-10-27.)
- **Case-first UI (user, 2026-10-27):** the case is where work happens; chat outside a case stays, second.
  Two sidebars from two layouts under `(app)` (one `SidebarProvider` above both): `(main)/layout.tsx` outside a case
  (Home, Cases, the 5 most recent cases, Quick chats: plain chats, 5 then "Show more"), `cases/[id]/layout.tsx`
  inside one (All cases, a case switcher, Overview, Files, the case's chats, Case settings). Routes: `/` Home (recent
  cases, New case, a quick-question box); `/cases/<id>` overview (facts, a question box that starts a case chat, latest
  chats, files by group; the case dashboard grows here); `/cases/<id>/chats/[[...chatId]]`; `/cases/<id>/files`;
  `/cases/<id>/settings`. Case pages to come (documents, tasks, calendar) go in the case sidebar; **connections are
  global** (per user, in settings), never inside a case: a case page uses them. A case chat is a `chats` row with
  `case_id`: the browser sends `caseId` with a new chat's first message, the server checks the case (`caseOf`) and
  keeps a stored chat's own case; the main agent gets the case's title and facts (6,000 chars) at the end of its
  instructions, so the shared start stays in the provider's cache. "Move to case" (`chat.move`) puts a quick chat into
  a case; a stored case chat opened at `/chats/<id>` redirects into its case. Cases list by last activity (created,
  last file, last own chat). Not built: connections. (The case-file tools came 2026-10-27, below.) Tested in a browser
  2026-10-27 (test user, dev server): case chat from the overview (the answer reasoned from the facts' dates), quick
  chat from Home, move to case, every route, 390 px. Moving route folders into groups left `next dev` serving the old
  tree (404 on every case route) until it was restarted.
- **Case files in the agent (user, 2026-10-27):** three tools, like the law's search -> read, not one tool with modes
  (`ai/tools/files.ts`): `fileSearch(query, files?, types?, mode?, limit?)` -> `{file, title, type, page, snippet}`
  (300 chars; the Zilliz `files` collection, scope `case:<id>` and the case's file ids inside the query);
  `fileCard(files? | types?)` -> the categorizer's card (type, language, pages, parties, dates, court, case numbers,
  laws cited, tags, summary), up to 10, and with no input a one-line list of every file (ref, title, type, pages,
  state); `fileRead(file, pages?: "4" | "3-6")` -> the pages in full from `extract.json` (8 pages or 24,000 chars a
  call, at least one page; `more` = next page). Chunks never cross a page, so every hit and quote has one page. A file
  is named by its **ref**, the first 8 hex chars of its id (longer only on a clash, the older file keeping the short
  one): stable while the file is in the case, so an earlier answer's citations keep naming the same file (F1, F2
  numbering would shift on a delete). A ref the case does not have, a file still being read or with no text, a page
  past the end: answered in words, not errors.
  **No file list in the prompt (user, 2026-10-27):** the instructions say how many files the case has, name only the
  ones search cannot reach yet (still being read, no text: up to 10), and how to use the tools; the agent finds files by
  search and asks for a card when it needs to know what a file is. First built with every file's card (summary
  included) in the prompt: ~200 tokens a file on every step, R2 reads before each turn, a cap of 40 files in full, and
  the model cited files from their summaries without reading them (the plaint and letter of demand, 1-2 of 5-8 file
  citations in each of 4 runs). Now the turn starts from Postgres alone (`services/src/case-files.ts`: the row's
  `category` and `meta`); a summary is read from `card.json` only when fileCard asks; the prompt is the same size for 3
  files or 300. Rules: the files are the facts, the corpus the law; a document shows what its author says; search the
  files before asking for a fact; a snippet or a card is not a page read; cite a page read with fileRead as
  `[[ref:pN|label]]`; before writing, read every page relied on or leave it out. The UI checks file citations against
  the chat's fileRead outputs, shows the page as read in the panel ("Open file"), lists one file page cited for
  several clauses once per label; the trail shows file searches, cards and pages read. A plain chat is offered only
  the law tools (`activeTools`). Checked 2026-10-27 on the dev case "Perera v. Silva" (4 files) with
  `CASE=<id> services tool prompt|fileSearch|fileCard|fileRead` (an English query found the cash-payment line in the
  Sinhala/English notes first) and in a headed browser (test user, dev server): the agent listed the files, searched,
  read all 4 and cited 7 pages, all read (4 steps, $0.0013, 15k of 21k input tokens cached); twice the model sent a
  garbled fileRead (`{"file":"fileRead"}`), was told no such file, and corrected itself. Open: a code-side check of
  file citations before the answer is stored; card rows in the index (find a file by its summary); the categorizer
  wrote one summary in Sinhala, and gave the notes a title that is a sentence. **Changed the same day** (Source
  handles, below): no refs, a file is `f<n>` and a passage `c<n>` to the model; fileRead reads passages (chunks) by
  id or a file's pages as chunks; a file passage is cited, not a page.
- **Source handles (user, 2026-10-27):** the model never sees a real id. A mapper around the tools
  (`ai/src/sources/`) turns every id a tool returns into a short handle the first time, per chat: `s<n>` a law chunk
  (etl chunk id), `c<n>` a case file's chunk (`<fileId>:<n>`, its place in `chunks.json`), `f<n>` a case file; and
  the model's handles back into real ids before a tool runs. The tools are unchanged and work in real ids; each
  tool's id fields are declared once (`sources/specs.ts`), and a field of an output that holds an id must be there
  or it reaches the model (asOf's "read chunk N" text now says "read its byChunk"). The map is saved on the chat,
  `chats.sources` json, `{s3: [81234, "s. 22, Rent (Act No. 7 of 1972)"], c7: ["<fileId>:12", "Lease, p. 4"]}`: the
  real id and a label the mapper builds from the tool output (section from the path, the law's title with its number
  from the key when the title has none, a file's title and page); no text. Real ids alone are enough because the
  ETL only adds chunks in production, never renumbers (user, 2026-10-27; a rebuild that renumbers would point old
  chats' citations at the wrong chunk). **The database keeps real ids** (messages as the client got them); each turn
  the history is rebuilt in handles from the map (`partsToModel`), the same handles as before, so the provider's
  prompt cache still matches. The UI stream is rewritten on the way out (`sources/stream.ts`): `[[s3]]` ->
  `[[81234|label]]`, `[[c7]]` -> `[[f:<fileId>:12|label]]`, `[[f2]]` -> `[[file:<fileId>|label]]`, tool ids ->
  real; a citation split over deltas is held back until it closes; a handle the chat does not have is dropped.
  **Crop after cache (user, 2026-10-27):** the search tools return full text; the mapper puts every chunk with text
  into a per-request cache (`sources/cache.ts`, not saved), then cuts hits to 300-char snippets for the model. A
  fileRead of passages fileSearch returned is answered from the cache (no R2 read); a law read is a whole section
  (several chunks from the database), so only the same read again in a turn is answered from memory. **Numbers are
  the UI's:** a source's number is its place in the chat's order of first citation, shown on the chip with its label
  ("1 · Lease Agreement, p. 1"); a chunk never cited gets none, so there are no gaps. Clicking one opens the source in
  the sidebar: a law in full (`corpus.chunk` + `corpus.doc`) scrolled to the chunk and highlighted, with its changes
  and the source file; a case file in full, page by page, from its chunks (`case.fileChunks`: `chunks.json`, or cut
  the same way from `extract.json` when not indexed yet), the cited chunk highlighted, "Open file". Old chats still
  render: their `[[chunkId|label]]` is already the real form, and an old `[[ref:pN|label]]` shows as a chip with a
  note. Checked 2026-10-27 on "Perera v. Silva" in a headed browser: one question on the files and the Rent Act, 6
  searches, 33 provisions and 7 file passages read, 15 sources cited (7 file, 8 law), numbered and repeated with the
  same number, both viewers open at the cited chunk; the stored message and map hold real ids and labels. Tests:
  `ai/src/sources/sources.test.ts` (map, mapper, cache, crop, citations, parts, the stream).
- **Retryable and non-retryable errors (user, 2026-10-26):** one rule decides (`services/src/files/errors.ts`).
  Retried: network errors, timeouts, 408, 425, 429, 5xx, unknown errors. Not retried: a file its parser cannot read
  (`Unreadable`: a corrupt PDF, a .docx that is not a zip), other 4xx. Packages only describe their errors (an HTTP
  `status`, the AI SDK's `isRetryable`). The row keeps `{ message, retryable }` per step, so "Try again" shows only
  where it can help; `no_text` is not retryable until OCR is on (then reprocess extract).
- **LLM: DeepSeek** via Vercel AI Gateway (user, 2026-10-17; gateway changed 2026-10-18). The model per task (main agent, research agent, reading
  files) is one config value each, not code: picked later. Not checked yet: DeepSeek's API terms on training and data
  location (the privacy line below depends on it).
  **Cloudflare AI Gateway, dropped 2026-10-18 (why):** gateway `sllaw` (authentication on, logs on, cache_ttl 300 s, no rate
  limit), `cf-aig-authorization` = the Cloudflare token. **Unified Billing does not cover DeepSeek**: it serves
  OpenAI, Anthropic, Google AI Studio, Vertex, xAI and Groq only (docs); a DeepSeek call with no key goes to
  DeepSeek keyless and gets 401 "Authentication Fails (governor)", on both `/deepseek` and `/compat`. OpenAI via
  Unified Billing answered 402 "Insufficient unified billing credits" (none loaded; 5% fee on credits). So DeepSeek
  needs its key stored in the gateway (BYOK, alias `default`; no provider configs stored yet) or sent per request.
  Workers AI through the gateway works (`/compat`, model `workers-ai/@cf/...`, only `cf-aig-authorization`), but on
  the Workers Free plan DeepSeek V4 Pro/Flash, GLM-5.3 and Kimi K2.6 answer 403 "not available on the Workers Free
  plan"; free models with working tool calls: gpt-oss-120b, nemotron-3-120b, qwen3.8-27b, gemma-4-26b,
  glm-4.7-flash, llama-4-scout.
- **App tables never reference `docs`/`chunks` by foreign key or by chunk id alone:** `etl.publish` truncates
  them and a rebuild renumbers chunks. Pinned authorities and saved citations store `doc_key` + `label` + the quote;
  a chunk id is a cache, looked up again when gone.

- **Chats outlive pages, stop is immediate (user, 2026-10-18):** a zustand store (`apps/web/stores/chat-store.ts`) holds one AI SDK `Chat` per chat id, the drafts, `send` and `stop`; pages show a chat with `useChat({ chat })`, which leaves an external Chat running on unmount, so an answer streams on while the user is elsewhere in the app (spinner in the sidebar, a dot when it finished unseen). A new chat's first message moves the question box from the middle to the bottom and brings the thread in (motion `layout`), and `history.pushState` makes the URL `/chats/<id>` without a navigation, so nothing unmounts; a reload loads `/chats/<id>` from the database. Checked in a browser on a copy of the route with a fake slow stream: URL changed in place, words streamed, the answer kept streaming while another chat was open and was complete on return, unread set while away and cleared on return, with the sidebar's refreshes running. **Stop** (send becomes stop while an answer runs) is the SDK's own: the Chat's `stop()` aborts the request, the route forwards `req.signal` as the agent's `abortSignal`, and `onFinish` stores the answer so far (under `after()`, so the write lands). On Vercel this needs `supportsCancellation` (`apps/web/vercel.json`). The server cannot tell stop from a disconnect, so a closed tab, a reload or a lost connection also stops the answer, keeping what was written. Weighed and dropped (user wanted a stop that acts at once): running every answer to the end on the server (`consumeSseStream` under `after()`) with a stop endpoint that sets a flag the run polls every 1.5 s, the SDK's documented pattern for resumable streams ("Stop an Active Resumable Stream"). Measured with the SDK's mock model, abort after 0.7 s: `onFinish` gets the partial text with or without `consumeSseStream` (its `isAborted` is false without it, so the stored message carries no stopped mark).
- **UI (2026-10-18):** shadcn/ui (radix, `apps/web/components/ui`) on Tailwind v4; light/dark/system via next-themes (class on `<html>`). Palette (2026-10-27): navy + brass, navy the one action colour in both themes on cool white / night navy, brass for the law and `--brass-ink` for brass text on paper; one radius scale (6px controls, 8px cards, 12px panels) and ink-tinted shadow tokens (`--elev-*`: xs cards, md the composer, lg menus), all in `app/globals.css`. Logo: a one-colour serif § tile in the theme's ink (`components/brand.tsx`, `app/icon.svg`); the name stays sllaw until one is chosen (Latin and coined names checked against Sri Lankan and legal-AI products, none picked). Citations (2026-10-27): inline chips are buttons, icon + number | label, laws brass with a landmark icon, case files blue with a file icon (`TONE` in `components/chat/source-view.tsx`); the panel lists them grouped by document with a snippet, and a citation opens on its cited text, its amendments folded, then the whole document, with prev/next; Geist for the interface, Source Serif 4 for headings and statute text, so the law reads apart from the answer. Clerk's own `<SignIn/>`/`<SignUp/>` at `/sign-in`, `/sign-up`, styled by mapping `appearance.variables` to the theme's CSS variables; every other page needs a session (`proxy.ts`). Signed in: (sidebar and `/`: Case-first UI, 2026-10-27), citations beside the thread at xl, in a sheet below.
- **Accounts (user, 2026-10-18):** `users`, `workspaces`, `workspace_users` (role: admin | member, Clerk's org role
  without `org:`) keyed by our own uuid, each with its `clerk_id`; everything else in the app refers to our ids. A
  Clerk webhook (`/api/webhooks/clerk`, Svix-verified) keeps them in step: user, organization and
  organizationMembership events, upserts by `clerk_id`; a membership event carries its organization and user, so it
  upserts both and event order does not matter. `signedUser` turns the Clerk session into our account (user, their
  workspaces, the active one = Clerk's active org); `user.me` returns it. A user deleted in Clerk leaves their cases
  with `created_by` null. The app database is `app` in Neon sllaw-app (created 2026-10-18), beside the corpus
  (`neondb`); both share the branch's 512 MB (corpus 179 MB that day). 2026-11-18: the app reads the corpus from
  schema kb in sllaw-etl (`ETL_DATABASE_URL`); `neondb` here, the retired v1 copy (238 MB, read by nothing), was
  dropped (user); the project limit is now 1 GB. Check: `pnpm --filter @sllaw/services check-accounts`.
- **Auth: Clerk, multi-user workspaces from the start** (Clerk Organizations). Sign-up creates the user's
  workspace; all data is keyed by `workspace_id`, with members and roles in the model. v1 only hides inviting
  members, so opening it later is a UI change.
- **Data:** app reads a new Neon project pushed from ada (#12); vectors in a hosted vector DB (#4); uploaded files
  in R2.
- **Privacy, v1:** no PII masking (it breaks legal reasoning: party names matter, and lawyers already paste files
  into free ChatGPT). LLM via API (not used for training). Deleting a case deletes its files and chunks.
- **Agents: Vercel AI SDK** for chat and the answering tool loop (search chunks, read doc, follow links, read case
  file). Cloudflare Agents SDK later, only for asynchronous work (long jobs, scheduled watches); state stays in Neon.
- **LLM calls go through Vercel AI Gateway** (user, 2026-10-18; the AI SDK's built-in `gateway` provider, no
  provider package): one key for every provider (`AI_GATEWAY_API_KEY` locally, OIDC on Vercel), each call carries
  `providerOptions.gateway.user` = workspace id and `tags` = task (`ai/models.ts`), so spend reports group by
  workspace; fallbacks (`models`), `zeroDataRetention` / `disallowPromptTraining` filters. Cost per workspace is
  what pricing is set from. Embeddings stay on Workers AI (bge-m3, `packages/search`).
- **Gateway's own usage data (checked 2026-11-12, Vercel docs, not called yet):** `GET /v1/report` (group_by user,
  tag, model; date_part hour; UTC dates) gives aggregated spend and tokens, Pro/Enterprise teams only, freshness and
  rate limits not documented; `GET /v1/generation?id=` gives one call's total/gateway/inference cost and tokens, but
  only after an asynchronous delay ("Usage event not found" at first); gateway budgets (`/ai-gateway/budgets`) cap a
  team, project, API key or Vercel team member, not our `user` value; `GET /v1/models` (no auth) lists per-token
  prices. So our ledger, priced by the cost returned inline with each call, is what limits read; the report only
  reconciles. **Tag surcharge measured on dev (2026-11-12):** 106 chat calls, billed minus inference cost >= $0.00015
  every call (one tag), average $0.000308, max $0.00165, 23% of chat spend; what the extra above $0.00015 is was not
  found. Tags kept (user, 2026-11-12, brief spend-limits).
- **Every gateway call is one `llm` row** (2026-11-12, brief spend-limits): `meterCall` (`ai/models.ts`) for model
  steps (generate, stream) and decisions (Jev) alike, priced by the cost the gateway returns inline. Without one (a
  reply with no cost, or a stream cut off by the stop button: no finish part, so no usage and no generation id), the
  row is still written, `estimated`: the generation record (`/v1/generation`, polled 2, 4, 8 s) when there is an id,
  else tokens at the `/v1/models` list price (a cut stream's tokens are counted roughly: its prompt and the text that
  came, 4 characters a token; `meta.cut`; a stop before the reply began, when `doStream` itself rejects, is metered
  the same way with the prompt alone, found live 2026-11-12). The tag surcharge is `reportingTagWriteCost` in the gateway's metadata,
  $0.000075 a tag on a Jev call (probe, 2026-11-12).
- **Usage per message (user, 2026-10-20):** each assistant message stores `usage` (jsonb: model, providers, steps,
  input/cached/output tokens, `cost` = inference, `gatewayCost` = billed, ms, the gateway's generation ids), summed
  over its steps in `streamChat`'s `onStepEnd`. Checked against the gateway's per-generation records. Each `tags`
  entry is billed $0.00015 per call (20% of a 6-step turn, $0.0045). `messages.parts` is **json, not jsonb**:
  jsonb reorders keys, so replayed tool-call inputs differed from what the model sent and the provider's prompt
  cache missed from the first tool call on (turn 2 of a chat: 2,432 of 18,186 input tokens cached). Weighed and
  dropped: keep jsonb and sort keys in a model middleware; `parts` is never queried, and any path around the
  middleware would silently break the cache.
- **Usage ledger (user, 2026-11-03):** `usage_events` (app database, migration 0006) holds only usage that costs us
  money or that a plan will be priced on; product analytics (pages, clicks) go to PostHog later, not here. One row
  per call: `kind` (llm, embed, ocr, vector, storage), `task` (chat, file.extract/categorize/index, upload), model,
  `quantity` (jsonb: tokens, pages, chars, bytes, calls), `cost_usd` (the gateway's billed cost for LLM calls; our
  list price for bge-m3 and Mistral OCR, `estimated` true; null for Zilliz, R2 and self-hosted OCR, whose quantities
  are kept), `ref` (chat:<id>, file:<id>), `idem` (gateway generation id, stored once). No foreign keys: spend outlives
  what it was for. Usage and spend are sums over it (`usage.summary`, workspace admins). `@sllaw/usage` is the meter:
  ai, search and extract call `meter()` where a call's size is known; services opens a scope (workspace, user, task,
  ref) around a chat turn and each file step and flushes the writes before the function ends. Checked 2026-11-03: a
  2-step streamed turn read after its scope closed is metered for its user (models.test.ts). Not metered: a chat step
  cut off by the stop button (no usage reported), stored bytes over time (a gauge: `files.size`, not events), law
  search outside a chat (none exists). Plan limits: see Limits (2026-11-09). **Backfill (migration 0006, user, 2026-11-03):** every assistant message with
  `usage` becomes one `llm` event (task chat, its chat's workspace and user, cost = gatewayCost, steps and generation
  ids kept, `meta.backfill`, idem `message:<id>`): one event per turn, not per step. Dev, 2026-11-03: 85 messages ->
  85 events, 5 workspaces, 6 users, $0.1262 and 2,239,013 input tokens, equal to the messages' sums; 15 assistant
  messages from before 2026-10-20 have no usage and stay unmetered.
- **Platform admin pages (user, 2026-11-03):** `/admin` for platform staff: `users.is_admin` (migration 0007, set by
  hand in SQL: `update users set is_admin = true where email = '...'`), checked by the `superAdmin` procedure. View
  only for now: **Usage** (the period's totals, every workspace with members, stored bytes and usage, every user who
  used anything), a workspace (members and what each used, usage per kind/task/model), **Users** (each user's
  workspaces and role in each, cases, joined, the period's chats and cost) and a user (per workspace, per
  kind/task/model). Periods: this month, last month, 7, 30, 90 days. **Normal users never learn it exists (user,
  2026-11-03):** superAdmin answers NOT_FOUND (not FORBIDDEN), so `/admin` is the 404 page; the sidebar's Admin link is
  built on the server only for staff (passed into the client sidebar as a slot, so no client bundle names it);
  `user.me` leaves out `isAdmin`. Checked 2026-11-03 on the dev database with the test user: every admin procedure
  NOT_FOUND as a normal user, all answer as admin; signed out, `/admin/*` redirects to sign-in like any other path.
- **Limits (user, 2026-11-09):** a plan is the **user's**, not the workspace's: one allowance per lawyer across all
  their workspaces (each user has one hidden workspace today; seats for firms come later as `user_plans` rows with
  `source = workspace:<id>`, so the check does not change). Workspaces stay as they are, no new features on them until
  a firm asks. Two kinds of metric (`services/src/limits/rules.ts`, `METRICS`): **counters** from `usage_events`
  (which outlive deleted chats and cases, so deleting gives nothing back), reset at Sri Lanka midnight or on the 1st:
  `messages` (a new `action` event `chat.message` per message sent, idem `chat.message:<id>`), `spend` and
  `spend_month` (USD: the sum of `cost_usd` of every `llm` event of the user, any task: chat, their files'
  processing, re-typing; replaced `tokens`/`tokens_month` in migration 0010, 2026-11-12, brief spend-limits),
  `searches` (Zilliz calls in a chat turn: inside a chat
  every vector call is a search); **caps** from the tables, what exists now: `case_files` (files in a case, checked
  against the case author's plan) and `storage` (bytes of the files a user owns, pending uploads at their declared
  size). No message or upload data is recorded twice. Config: `plans` (one `is_default`), `plan_limits` (no row =
  no limit), `user_plans` (from/until, note, set by; the active row with the latest start wins, else the default),
  `user_limits` (a user's own max in place of the plan's until it expires; null = unlimited); migration 0008 seeds
  **Free**: 10 messages, 300 searches a day, 20 files per case, 1 GB; 0010 sets $0.20 a day and $2 a month
  (`max` is double precision since 0010). Checked before a chat turn (`checkChat`: a turn that starts under a counter
  may end over it; two sent at once can both pass), before a case upload (`checkCaseUpload`, spend first), and
  `checkSpend` wherever else model work starts: a private upload, `finishUpload` (an upload begun under the allowance
  is not processed past it), reprocessing a file or a case file, a re-type (security validator, 2026-11-12); work
  already started finishes and counts. Staff skip every check. `LimitReached` is a 429 from the chat route and
  `TOO_MANY_REQUESTS` from tRPC, its message for the user ("You have sent today's 10 messages on the Free plan...").
  Platform staff are not limited. Plans are cached a minute per instance. **Lawyers never see money** (user,
  2026-11-12): `usageStatus` sends spend as percent of the allowance (unit `percent`, "Today's allowance"), the
  per-day chart in percent of the daily allowance, and the limit message names no amount; staff
  (`usageStatus(.., { money: true })`) see USD. UI: `/usage` (the allowance today and this month as bars, per day this
  month with the daily limit as a line, the other limits), a hint above the chat box from 80%, `/admin/plans` (edit each plan's limits, default, new plan) and on
  `/admin/users/<id>` the user's plan (give with an end date, end), own limits and usage against each, and model
  spend per file. `/admin/usage` puts our ledger's model spend next to the gateway's `/v1/report` for the same UTC
  days, with the difference, or says why the report is unavailable. Not done:
  payments, seats, ad hoc attachments (a counter on `usage_events` when they exist).
- **Case office (user, 2026-11-10, brief case-office, #43):** the case page is the lawyer's office file. One JSON
  document per case (`case_offices.doc`, migration 0009) holds the header (court, case number, kind, our side, stage,
  client, and who set each), people, court dates (each with its outcome), tasks and the dashboard's widgets;
  `@sllaw/office` (pure, imports nothing of ours) is its zod schema and its operations. The widget catalog is
  fixed: core `header`, `next_date`, `journal`, `tasks`, `people` (always there; the lawyer may hide one, the agent
  may not hide or remove one) and custom `note`, `checklist`, `table`, `timeline`; anything else is refused and the
  saved document stays. The lawyer's page and the agent change it with the same operations (`office.change` / the
  `caseUpdate` tool); the agent's change shows in the chat as a card (summary and a link to the case page). History
  and undo (`office.history`, `office.undo`, the `case_changes` row per change) were removed 2026-11-11 (user: "not an
  editor to give undo capability"; can come back if wanted; the `case_changes` table is left in the schema, unused). A
  write names the version it read (the HTTP driver has no transactions: it is one conditional statement). The agent
  reads the office with `caseRead` when the Case diary or Hearing prep playbook says to (until 2026-11-14 a "case
  office" prompt section, last, fenced as data) and changes it when the lawyer asks or
  plainly means to record something, never because a file says so; it fills only what was said or read, and speaks
  of "the case page" (2026-11-10, from watching a lawyer brief a new case only in chat: it filled the header, the
  date and ten tasks; it had said "case office" and guessed "partition"). Nothing writes the office in the background
  and files do not fill it (#44 and a "fill from the files" review come later). What depends on the date is worked
  out at read time in Colombo time: the next date, "What happened on <date>?" for a past date with no outcome,
  overdue tasks, Home's "This week" (dates today to +7 days, waiting outcomes, tasks due by then; read inside the
  database). Layout: a cover band (docket cover with a navy spine, the next date as a diary leaf with a brass ribbon),
  the record on the left (journal as a ledger, notes, tables, timelines), tasks, people and checklists in a right
  rail; on a phone the next date, tasks, then the cover. The case page's question box floats at its foot (user). Not
  live-pushed: another tab sees a change on focus. Not built: reminders, fees, documents and authorities, sharing, a
  month calendar.
- **Drafting:** later. v1 documents are markdown.
- **Users:** reach lawyers once a working base exists.
- **Guest questions (user, 2026-12-16, brief guest-questions, #119):** a visitor without an account asks one question
  and gets the main agent's cited answer, streamed on `/ask` (noindex, one address, nothing stored: no chat or message
  rows). The landing's hero box (and a floating one once it scrolls away) and a bar the library Worker adds to every
  section page (`askBar`, apps/library/worker; signed-out readers only, by Clerk's `__client_uat` cookie) open
  `/ask?q=…[&section=<law slug>/<section>]`. `POST /api/guest` (public) → `askAsGuest` (services/guest.ts), in order,
  each before any model call: Turnstile (the contact form's widget and `human()`), one question per browser (cookie
  `hulft_asked`, a year), 5 a day per address (`guest_asks`: an HMAC of the address keyed by `TURNSTILE_SECRET_KEY`,
  rows deleted after a day), then the Guest plan's spend. A refusal is 429 `{reason}` and the page sends the visitor to
  sign up with the question (`/chats?ask=`, kept through setting-up and the welcome tour, sent as the new chat's first
  message). **One pot:** every guest answer is metered (task chat, ref `guest`) to one shared user and workspace
  (`clerk_id` `guest`, migration 0013) on the plan `guest`: `spend_month` 1 USD, edited in plan_limits like Free's
  (cached a minute); answers already running can overshoot it. The section's name comes from the corpus
  (`sectionContext`), never from the client. Cited sections open `/library/...`; judgments and gazettes ask for sign-up.
  Measured on the agent database: one answer $0.0026 (Article 126 time limit, 9 citations checked). Dev uses
  Cloudflare's Turnstile test keys (always pass; the test secret accepts only the dummy token, so a send without one is
  still refused). **Release order:** one library Worker serves both hulft.app and staging, so deploy it only after the
  release that brings `/ask` to hulft.app, or production readers get a bar that leads to a 404.
  The Guest user is a row in `users`: a count of sign-ups or users leaves out `clerk_id = 'guest'`.

## Moving the whole app to Cloudflare (spike #108, 2026-12-05): GO, about a day

Brief `docs/features/cloudflare-spike.json`; code on branch `app/cloudflare-spike` (never merged). Throwaway deploy
on workers.dev with dev data on **Workers Paid** ($5/month, bought that day), removed the same day.

**Measured** (OpenNext `@opennextjs/cloudflare` 1.20.20, wrangler 4.171.0)
- **Size:** 32,953 KiB uncompressed (7,461 gzip) of 64 MiB, the limit on both plans; startup 460-606 ms of 1 s.
  Without the Workflow SDK 30,201 KiB. The files Worker: 4,944 KiB, 136 ms.
- **Builds unchanged**, `proxy.ts` included (OpenNext: Node middleware experimental, not officially maintained).
  Sign-out redirect, sign-in and database reads work.
- **Free plan is not enough:** a research answer fails `Too many subrequests` (50 a request). On Paid, with
  `limits: {cpu_ms, subrequests: 10000}`: 8 searches, 34 provisions, 23 citations, 44 s, 1,507 ms CPU. Answers longer
  than 44 s (ours reach ~129 s) were not tried.
- **Stopped answer was lost; fixed on the branch:** the save asked for `waitUntil` only inside `onFinish`, after the
  client had gone. Fix: `consumeSseStream: consumeStream` (https://ai-sdk.dev/docs/troubleshooting/stream-abort-handling)
  plus a `waitUntil` taken when the request starts (which change does it was not separated; that promise must also
  resolve on error paths before it can merge). Reference: Node saves a stopped answer and model calls stop in 2 s.
- **Files:** Cloudflare Workflows in their own Worker (`apps/web/spike-files`), `runStep` unchanged; the app starts a
  run by `fetch` with a shared secret and `fileEvents` polls the row every 2 s (UI unchanged). 20.5 MB / 200 pages,
  48.6 MB / 50 pages, two 48.6 MB at once and a one-page scan (OCR) all ended done, first attempt; Workflow run CPU
  268-799 ms. The big files were mostly random image data that text extraction never decodes: this shows a ~46 MB
  buffer plus a text pass fits 128 MB, not that every 50 MB PDF does. Not tried: multi-page scan, a failing step's
  retries, retry / delete from the UI.
- **CPU per request** (light test traffic, many cold starts): page mean 143 ms (median 20, p90 481, n=373); tRPC call
  mean 290 ms (median 336, n=27); `file.events` stream ~40 ms for 30 s open (n=3).
- **Cost:** Paid includes 10M requests and 30M CPU-ms a month, then $0.30 per M and $0.02 per M CPU-ms
  (https://developers.cloudflare.com/workers/platform/pricing/); Workflows 500,000 steps (3 a file). Example inside the
  included CPU: 100K pages + 30K tRPC calls + 4K research answers = ~29M CPU-ms. The `/library` Worker shares the
  quota. Model spend for the spike: $0.054.

**What the move still needs** (estimate, not measured: 6-8 hours of agent work, about a day; the first figure of 4-5
days was counted in a person's days, while the spike itself ran in ~90 minutes)
1. Files for real: the Workflow Worker with tests, error and retry paths, timeouts, delete while busy (1-2 h).
2. App: keep OpenNext config; the stop-save fix; secrets with `wrangler secret` (the spike's build bundled
   `.env.local` into the Worker); drop the Vercel-only parts (`maxDuration`, `vercel.json`, `VERCEL_ENV` in
   `search/src/files.ts`, the Workflow SDK) (1 h).
3. Release, staging, previews (below) and DNS (2-3 h).
4. Check what the spike did not: Clerk webhook and a fresh sign-up on workerd, Clerk production keys, a long answer,
   routes next to `hulft-library` on hulft.app; validation and cutover (2 h; user steps and DNS waits come on top).

**Release mapping (from the docs, nothing built)**
- Staging and production: wrangler environments (`--env staging` / `production`, separate Workers with their own
  secrets and routes; https://developers.cloudflare.com/workers/wrangler/environments/). `NEXT_PUBLIC_*` values are
  built in, so each needs its own build.
- `staging` workflow: migrate, build, `wrangler deploy --env staging`. `release` workflow: migrate hulft-prod, build,
  `wrangler versions upload` then `wrangler versions deploy`; the `production` approval gate stays on GitHub.
- Previews (read 2026-12-05, none tried; https://developers.cloudflare.com/workers/previews/): `wrangler preview`
  (wrangler 4.135.0+; ours 4.171.0) gives each branch its own URL under the same Worker. Settings come from a
  `previews` block and secrets are set again; nothing is inherited. A Workflow is **not** created per preview: it
  binds to an already deployed one. Service bindings call deployed Workers, crons stay on production. URLs are public
  unless Cloudflare Access is set. A custom domain gives `<preview-name>.<domain>` through a wildcard DNS record and
  certificate, so staging.hulft.app as a preview named `staging` means a wildcard on `*.hulft.app`. The pages read do
  not say GA or beta, price, or anything about OpenNext. A **Version URL** (`wrangler versions upload`) is different:
  one version on the production resources.
- So staging as its own environment (above), not a preview (recommended, not yet agreed): same stable address, its own
  secrets and files Workflow, no wildcard. Per-branch previews can be added later.
- The files Worker deploys beside the app and shares the secret that starts runs.

**Running it again:** build `opennextjs-cloudflare build`; deploy `env -u CLOUDFLARE_API_TOKEN -u CF_ACCOUNT_ID
OPEN_NEXT_DEPLOY=true CLOUDFLARE_ACCOUNT_ID=<id> wrangler deploy --env-file /dev/null` (else the app's narrow token
from `.env.local` is used and refused); `enable_request_signal` is already on by compatibility date; OpenNext's page
still gives the removed 3/10 MiB limits. The 2026-12-01 note below (3 MB, Node middleware unsupported) is stale.

## Hosting on Cloudflare (cloudflare-move #109, 2026-12-05; replaces what this file says about hosting on Vercel)

Only hosting moved: Neon, R2, Zilliz, Clerk are as before, and every model call still goes through Vercel AI Gateway
(a key per environment). The last Vercel version is tagged `vercel-final`.

| | staging | production |
|---|---|---|
| Address | staging.hulft.app | hulft.app |
| App Worker | `hulft-app-staging` | `hulft-app-production` |
| Files Worker (Workflow) | `hulft-files-staging` (`hulft-files-staging`) | `hulft-files-production` (`hulft-files`) |
| Database, files, vectors, Clerk | sllaw-app, sllaw-files, `files`, development | hulft-prod, hulft-files, `files_prod`, production |

- **Config:** `apps/web/wrangler.jsonc`, `apps/files/wrangler.jsonc`; the app is built by OpenNext. The files Worker has
  no route, domain or workers.dev address and deploys first (the app binds its Workflow). `/library*` stays the
  `hulft-library` Worker, whose route wins over the app's custom domain.
- **Secrets** live on each Worker (`wrangler secret`, kept across deploys). GitHub environments hold `DATABASE_URL`
  (migrations) and `CLOUDFLARE_API_TOKEN` as secrets, `CLOUDFLARE_ACCOUNT_ID` and the Clerk publishable key as
  variables. Keys made for Cloudflare (2026-12-05): Neon roles `hulft_cf` (app databases) and `hulft_cf_reader`
  (sllaw-etl), Cloudflare tokens "hulft-cf ...", Zilliz `hulft-cloudflare`, Clerk `hulft-cf`, AI Gateway
  `hulft-cf-staging` / `-production`.
- **Accepted risk** (user, 2026-12-05): GitHub's `staging` environment holds the same Cloudflare deploy token as
  `production` and asks no approval, so code merged to main could change production Workers. A token with Editor on
  only the staging Workers cannot deploy the files Worker (its Workflow: `not_entitled`, code 10105, and there is no
  Workflows permission to add). To close it later: a required reviewer on `staging`.
- **Release:** merge to main deploys staging; the `release` workflow deploys hulft.app after the owner approves. By
  hand only committed, validated code (guard). `wrangler versions list --env production` shows what is live.
- **Roll back:** `wrangler rollback --env production` in `apps/web`, and in `apps/files` if it changed. Migrations stay;
  data comes back through Neon's restore history.
- **Staging is behind Cloudflare Access** (user, 2026-12-05; Zero Trust Free, team `dawn-river-0eb5`): application
  "hulft staging" is all of staging.hulft.app, policy "owner only" (the account owner's email; Cloudflare login or an
  emailed one-time PIN, session 24 h). Application "hulft staging public paths" bypasses `/api/webhooks/clerk` (Clerk
  must reach it; unsigned still 400) and `/library` (public, static; d5). Set in the dashboard, nothing in the repo.
  Checked with curl: `/`, `/sign-in`, `/chat`, `/api/trpc/*`, `/robots.txt` and `/sitemap.xml` get the login;
  `/library`, its sitemaps and law pages 200. The app's pages also answer `noindex`.
- **A build by hand comes from a clean copy** (`git archive HEAD`): Next copies `.env.local` into the Worker, so
  `scripts/no-env.mjs` (wrangler's build command) refuses a deploy of a build that holds env-file values.
  Without a download (2026-12-16, proper-website): `git archive HEAD | tar -x -C ~/.cache/sllaw-clean`, then hard-link
  each `node_modules` of `app/` into it (`cp -al`; `pnpm install --offline` misses tarballs, and /tmp is another disk so
  links fail there); build with `NODE_ENV=production` and the environment's Clerk publishable key, deploy as above.
  Staging is behind Access: time or walk it in the owner's Chrome (Navigation Timing), not curl (it gets the login 302).
- **Cutover to hulft.app** (done 2026-12-05): apex CNAME to Vercel deleted, www a proxied `A 192.0.2.1` record with a
  Redirect Rule to hulft.app, `*.hulft.app` CNAME deleted, `sllaw.vercel.app` out of `sllaw-files` CORS; Clerk's
  CNAMEs stayed. Learned: delete a record that holds a custom domain's name **before** approving the release (deleted
  after, the deploy failed with 100117); a new Clerk webhook endpoint had only `user.updated` subscribed and sign-up
  failed until all nine user, organization and membership events were ticked.
- **HTTPS is a zone setting** (hulft.app, Cloudflare → SSL/TLS → Edge Certificates, set 2026-12-05): Always Use
  HTTPS on; HSTS 12 months (Cloudflare's longest; Vercel sent 24), no includeSubDomains, no preload. Vercel did both
  itself, the Workers do not.
- **A custom domain** is refused while a DNS record holds the name (error 100117): delete it first. The old host kept
  answering for a few minutes afterwards.

## Not decided

- Pricing (per-lawyer monthly in LKR, free tier, student plan: not set).
- Reading uploaded scans: text-layer PDFs and .docx first; scans need an OCR API (LightOn runs on ada, not in
  production).
