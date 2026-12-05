# app — the sllaw app

Turborepo + pnpm. Product and decisions: `../docs/APP.md`. The corpus it answers from is built by `../etl/`.

```bash
pnpm install
pnpm dev          # apps/web on :3000
pnpm typecheck    # every package
pnpm test         # unit tests (Vitest), every package; pnpm test:watch on change
pnpm build
```

Env: `apps/web/.env.local` holds the development values (dev database, dev Clerk, R2 `sllaw-files`); nothing pulls it
from a service. A new variable goes into `.env.local`, `.env.example` and each Worker that reads it (`wrangler secret
put <NAME> --env staging` / `--env production` in `apps/web` and `apps/files`); a `NEXT_PUBLIC_*` one is built in, so it
goes into the GitHub environments' variables and the `deploy` action. Hosting, release and rollback: `../docs/APP.md`,
"Hosting on Cloudflare".

## Boundaries

A plain dependency tree; imports only go down it:

```
apps/web → api → services → db
                          → etl_db
                          → search
                          → storage
                          → extract
                          → ai  (ports: services fills them in ctx when it runs an agent)
usage: imported by ai, search, extract, services (it imports nothing of ours)
office: imported by db, ai, services, api, apps/web (pure: the case office's schema and operations; imports nothing of ours)
```

- **`db`**: the app's own database (`DATABASE_URL`: database `app`; production in Neon hulft-prod, staging, previews
  and local dev in Neon sllaw-app and its `agent/<slug>` branches, 2026-11-29; the retired v1 corpus `neondb` was dropped 2026-11-18).
  Per-environment too: `R2_FILES_BUCKET` (hulft-files / sllaw-files) with its own token, `ZILLIZ_FILES_COLLECTION`
  (files_prod / files), the Clerk keys (production instance on hulft.app / development). Shared and read-only: the
  corpus (`ETL_DATABASE_URL`, `R2_LAW_*`, Zilliz `chunks`). A new migration runs on sllaw-app main before its merge and
  on hulft-prod before the promotion that needs it (the guard asks).
  drizzle schema, client, and every query on it. Nothing else.
  Migrations: `pnpm --filter @sllaw/db generate` / `migrate`.
- **`etl_db`**: the corpus: schema `kb` in the ETL's state database (`ETL_DATABASE_URL`, Neon sllaw-etl): schema,
  client, queries on `docs`, `chunks`, `links`. **Read-only, no migrations**: the v2 pipeline's publish step
  (`etl/v2/downstream.py`) replaces changed documents in one transaction. A chunk's id is its `vid` (the Zilliz id,
  under 2^53); chunk text is not in the database but in R2 text parts (`src/text.ts`: bucket `R2_LAW_BUCKET`, its
  own read-only key `R2_LAW_ACCESS_KEY_ID`/`R2_LAW_SECRET_ACCESS_KEY`), cached in memory (content-hash names, never
  change). The app database stores `doc_key` + `label` + quote, never a chunk id alone, and no foreign key crosses
  the two databases.
- **`search`**: the vector DB (Zilliz now): law chunks (`chunks`, written by `etl/embed.py`) and user files
  (`FileIndex`: the Zilliz `files` collection, `pnpm --filter @sllaw/search files-collection` creates it; chunking;
  filtered by workspace and scope inside the query; a doc_type filter is resolved to file ids in Postgres). It owns the query embedding (bge-m3, the model the
  index was built with): it takes text, not vectors. Changing the vector DB or the embedding model is a change here
  alone.
- **`storage`**: the blob store (`BlobStore`: put, get, head, deletePrefix, signed upload/download URLs). R2 (the
  `R2_FILES_BUCKET`, apart from the ETL's bucket); `memoryStore` is a fake for unit tests only (no memory mode in the app, user 2026-11-15).
- **`extract`**: a file's bytes -> its text, page by page. One `Extractor` per format (unpdf for text-layer PDFs,
  mammoth for .docx, plain text and HTML); OCR through an `OcrProvider`: the endpoint gets a signed URL to the
  whole file and returns its pages as JSON (`ocrFromEnv`: `mistralOcr` with `OCR_PROVIDER=mistral` + `MISTRAL_API_KEY`,
  else `httpOcr` when `OCR_URL` is set); otherwise the app uses `ai`'s `gatewayOcr` (Gemini 3 Flash, one page a call:
  a scanned PDF's pages go as their images, `ocrPage`), wired in `services/src/files/deps.ts`; `OCR_PROVIDER=off`
  turns OCR off. `NoText` when there is none.
- **`services`**: the business logic. Calls the queries in `db`, `etl_db` and `search` and the agents in `ai`;
  never writes SQL or imports drizzle. Builds the `ctx` agents run with.
- **`ai`**: LLMs, tools and agents. DeepSeek via Vercel AI Gateway, one model per task (`MODEL_<TASK>` env);
  every call goes through `model(task, workspaceId)`. **The one package with ports** (`src/ports.ts`): its tools
  need search, read, links, as_of, which are services, while services calls ai; importing services would be a
  cycle. So everything an agent gets comes in one `ctx` (workspace, user, case, scopes, ports), built by services
  and already scoped to the request; tools (`tools/`) close over it, agents (`agents/`) take it. Imports no
  package of ours but `usage` (the model middleware meters every call).
  An agent is a **setup** (`agents/<name>.setup.ts`, built by `prompt/build.ts`): prompt sections (`section(title,
  content, { when })`, nested = a heading level down) and tool groups (`toolGroup({ name, when, tools })`), each
  conditional on the turn's input. A new kind of chat or source is a new section and tool group with a `when`, not an
  edit to one string. Sections that change per chat (the case) go last, for the prompt cache. Guardrails
  (`prompt/guard.ts`): `groundRules` in every prompt, user and file text fenced with `data(tag, text)`, and tools only
  for what the chat may use (no file tools outside a case). A flow beyond law research (files, a file's details, the
  case page, hearing prep) is a **playbook** (`src/playbooks.ts`: name, when, where, text), not a prompt section: the
  base prompt lists the chat's playbooks, the agent opens one with the `playbook` tool or the lawyer picks one (a
  `data-playbook` part on their message), and its text lands at the end of the chat (docs/APP.md, Playbooks). A new
  flow is a new playbook; tools stay fixed per kind of chat.
- **`usage`**: the meter (docs/APP.md, Usage ledger): `meter(event)` where a paid call's size is known (model
  middleware, embed, Zilliz, OCR), `withUsage(scope, fn)` in services around a chat turn or a file step (who it is
  for), `flushUsage()` before the function ends, and the sink services sets (`services/src/usage.ts` ->
  `usage_events`). The one package every other may import. Only usage that costs money or is priced; no analytics.
  Kind `action` is a user action a plan limits (a message sent); the limits themselves are `services/src/limits`
  (docs/APP.md, Limits).
- **`office`**: the case office (docs/APP.md, Case office): the zod schema of a case's office document (header,
  people, dates, tasks, widgets from the fixed catalog), the operations the page and the agent apply (`apply`), the
  item-level diff (`restore`/undo removed 2026-11-11: the office is not an editor), and date helpers (next date, waiting outcomes, Colombo today). Pure, like
  `usage`: every layer may import it; the web app imports it for types and date logic only (data still goes through
  `api`).
- **`api`**: tRPC routers, thin: input validation (zod), auth, one service call. No logic, no queries, no ai.
  Procedures by role: `signedUser`, `superAdmin`, `workspaceUser`, `workspaceAdmin`, `caseViewer`,
  `caseEditor`, `caseAuthor`, `chatViewer`, `chatOwner` (docs/APP.md, Access).
- **`apps/web`**: Next.js UI. Calls `api` only (tRPC).
- **`apps/library`** (library-cloudflare #106): the public library as static files (`next build` with `output:
  "export"`), rendered on ampere and served from R2 by a Cloudflare Worker on hulft.app/library*; the app Worker serves
  none of it. Reads the corpus through `services` at build time only, and reuses `apps/web`'s components (`@/*` points
  there); in its build `next/link` is a plain `<a>` and Clerk's provider is `@clerk/react` (next.config.ts).

Switching a technology (vector DB, embedding model, LLM, database) is a change inside its one package (`etl_db`,
`db`, `search`, `ai`); its exports stay the same.

Packages export TypeScript source (`exports: ./src/index.ts`); Next compiles them (`transpilePackages`), so
there is no build step per package. A new package goes in that list.

## Files

Two services: the **file service** (`services/src/files`) is generic: a caller creates a file with the steps it needs
and the scopes it is found under (`Need`), and it stores it, runs those steps and reports their states. The **case
service** (`services/src/cases.ts`) checks the case, then creates the file with every step under `case:<id>`. The api
forwards: `case.addFile` / `file.startUpload` -> the browser PUTs to the signed URL -> `file.finishUpload` starts a
run (`files/runner.ts`; its id in `files.run_id`). On Cloudflare that is a Workflow in its own Worker, `apps/files`
(one durable, retried step per pipeline), reached only through the app Worker's `FILES` binding; elsewhere the steps
run once in the process.

Three pipelines on one `files` row (`services/src/files/pipeline.ts`), each behind its package's interface, joined
only by the row's step states and the file's folder in the store (`files/<id>/`): **extract** (original ->
`extract.json`; a scan goes to the OCR provider as a signed URL when one is set), then side by side **categorize** (->
`card.json`; `category` + `meta` on the row, the summary stays in the store) and **index** (-> `chunks.json` +
vectors under the row's `scopes`). `runStep` is the only writer of step state, for the workflow and the tests alike,. A step's state is
null when the file does not need it (an asset: stored and done). No file content in Postgres.

Live status: the tRPC subscription `file.events` (server-sent events: `snapshot`, tracked `state`..., `end`) polls the
row every 2 s. Everything the browser asks goes through tRPC except `/api/chat` (AI SDK stream) and the Clerk webhook.
The client keeps every upload in `apps/web/stores/upload-store.ts` (zustand, global: start, PUT with progress,
finish, follow); `components/upload-tray.tsx` shows them on every page, `useFileStatus(fileId, initial)` on a page.

Errors are retryable or not (`services/src/files/errors.ts`, the one rule): network errors, timeouts, 408/425/429/5xx
and unknown errors are retried by the workflow (3 attempts); a file its parser cannot read (extract's `Unreadable`)
and other 4xx fail at once. A step's error is `{ message, retryable }` on the row, and the UI offers "Try again" only
when it can help. No sweep or cron: a step whose function was cut off is retried by its run, which claims it back at
once; `file.reprocess` reruns retryable failures and steps a stopped run left open.
**Busy** (db `files.ts`, one SQL rule): a step running, extract pending, or categorize/index pending after extract
is done, within 15 minutes of the row's last write. While busy, delete is refused (CONFLICT) and reprocess starts
no second run. Delete marks the row `deleting` first (no run claims it), then removes vectors, blobs, row. A claim
makes its run the file's owner (`run_id`); a step's end is written only by its owner.
**Step timeouts** (`STEP_TIMEOUT`, pipeline.ts): extract 240 s, categorize 240 s (the reader takes up to 10 steps), index 180 s, under the Workflow step's
6 minute limit (`apps/files`). `runStep` aborts the step's signal (passed to OCR, the model, embedding and Zilliz calls) and records
a retryable `StepTimeout`: 3 attempts, then failed with "Try again". Raise them only with that limit. `<step>_by` records what produced each output, so files done by an older version can be found.

## Tests

Vitest (`vitest.config.mts`): `*.test.ts` beside the code in `packages/*/src`, in memory only (no database, R2, model
or Zilliz), run by `pnpm test`. The file pipelines: `services/src/files/{pipeline,errors}.test.ts`,
`extract/src/extract.test.ts`, `search/src/chunk.test.ts`. Checks against real services stay scripts, run on
purpose: `services check-accounts` and `services check-cases` (dev database), `services eval-chat`, `services eval-details` (a file's details corrected when asked, in a
case chat; writes that file's details) and `search eval` (model and Zilliz, cost).
