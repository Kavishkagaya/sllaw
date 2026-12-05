// The file service: generic file processing. A caller (the case service, a user's own files, later attachments and
// logos) creates a file with the steps it needs and the scopes it is found under; this service stores it, runs those
// steps as a run (a Cloudflare Workflow) and reports their states, live, as server-sent events. It knows nothing of cases: who may
// add or see a file through a case is the case service's (../cases.ts). Functions taking an Account are for a
// user's own files (owner only); the rest take ids and trust their caller.

import { DOC_TYPES, FIELDS } from "@sllaw/ai";
import {
  createFile,
  deleteFileRow,
  type FileRow,
  fileById,
  filesOfOwner,
  markDeleting,
  resetSteps,
  STEPS,
  type Step,
  type StepError,
  setRun,
  setUploaded,
} from "@sllaw/db";
import { getJson } from "@sllaw/storage";
import { flushUsage, meter } from "@sllaw/usage";
import type { Account } from "../accounts";
import { checkSpend } from "../limits";
import { appDeps } from "./deps";
import { type Card, type Deps, type FileEvent, keys } from "./pipeline";
import { startRun } from "./runner";

export type Signed = Account & { workspace: NonNullable<Account["workspace"]> };

export const MAX_SIZE = 50 * 1024 * 1024;
const URL_TTL = 15 * 60;

/** What a caller asks for: the steps the file needs beyond upload (none: only stored, like a logo) and the scopes it
 *  is found under in search. Categorize and index read extract's text, so asking for either asks for extract too. */
export type Need = { steps: readonly Step[]; scopes: string[] };
const withExtract = (steps: readonly Step[]): Step[] =>
  STEPS.filter((s) => steps.includes(s) || (s === "extract" && steps.length > 0));

export type FileInput = { name: string; mime: string; size: number };

// ---- for other services: by id, no access check ----

/** Step 1 of upload: the row (upload pending) and the signed URL the browser PUTs the bytes to. */
export async function createUpload(owner: { workspaceId: string; userId: string }, input: FileInput, need: Need) {
  if (input.size > MAX_SIZE) throw new Error(`file too large: ${input.size} bytes (max ${MAX_SIZE})`);
  const pending = Object.fromEntries(withExtract(need.steps).map((s) => [`${s}State`, "pending"]));
  const f = await createFile({
    workspaceId: owner.workspaceId,
    ownerId: owner.userId,
    name: input.name,
    mime: input.mime || "application/octet-stream",
    size: input.size,
    scopes: need.scopes,
    ...pending,
  });
  const uploadUrl = await appDeps().store.uploadUrl(keys.original(f.id), f.mime, URL_TTL);
  return { fileId: f.id, uploadUrl, headers: { "Content-Type": f.mime } };
}

/** Starts a run for the file's pending steps and records its id on the row (a claim makes that run the file's
 *  owner). Returns once the run is queued. */
export async function startProcessing(id: string) {
  const runId = crypto.randomUUID();
  await setRun(id, runId);
  await startRun(runId, id);
  return runId;
}

/** Runs the given steps again, or by default the ones trying again can fix: failed with a retryable error, and left
 *  pending or running by a run that stopped. A new text means new categories and chunks: redoing extract redoes
 *  everything after it (name extract to read a file again, e.g. once OCR is on for a no_text scan). While a run is
 *  busy with the file nothing is reset and no run started (a second "Try again"): the row as it is comes back, and
 *  the caller follows the run already working on it. */
export async function rerun(f: FileRow, steps?: Step[]) {
  if (f.uploadState !== "stored") return null;
  const redo = steps ?? STEPS.filter((s) => canRetry(f[`${s}State`], f[`${s}Error`]));
  if (!redo.length) return f;
  if (await resetSteps(f.id, redo.includes("extract") ? STEPS : redo)) await startProcessing(f.id);
  return fileById(f.id);
}

/** Why a delete did not happen: a run is still working on the file (wait for its steps to end, done or failed). */
export type Removed = "removed" | "busy";

/** Deletes a file everywhere, once no run is busy with it: the row is marked deleting (no run claims it again), then
 *  its vectors and its folder in the store go, then the row (links to it cascade). A delete that fails half way
 *  leaves the row deleting, hidden from lists; deleting it again finishes the job. */
export async function removeFile(id: string, d: Deps = appDeps()): Promise<Removed> {
  if (!(await markDeleting(id))) return "busy";
  await d.index.remove(id);
  await d.store.deletePrefix(keys.dir(id));
  await deleteFileRow(id);
  return "removed";
}

/** A file's row, its card's summary, a download link and its status. */
/** Its text came, at least in part, from OCR (extract_by names an OCR extractor only when OCR ran): the lawyer is
 *  told to check names, dates and amounts against the original. */
export const readByOcr = (f: Pick<FileRow, "extractBy">) => /(^|[+:])ocr:/.test(f.extractBy ?? "");

export async function fileView(f: FileRow) {
  const { store } = appDeps();
  const card = f.categorizeState === "done" ? await getJson<Card>(store, keys.card(f.id)) : null;
  return {
    file: f,
    summary: card?.summary ?? null,
    fields: card?.fields ?? {},
    specs: card ? (FIELDS[card.docType] ?? []) : [],
    edited: card?.edited ?? [],
    docTypes: DOC_TYPES,
    downloadUrl: f.uploadState === "stored" ? await store.downloadUrl(keys.original(f.id), URL_TTL, f.name) : null,
    status: fileStatus(f),
    scanned: readByOcr(f),
  };
}

// ---- status, live ----

/** A step and its state; `error` says what went wrong and whether trying again can help. */
export type StepStatus = { step: FileEvent["step"]; state: FileEvent["state"]; error: StepError | null };
/** How far a file is: every step it needs with its state, and when the row was last written (ms). Events older than
 *  `at` are already in it. */
export type FileStatus = { fileId: string; at: number; steps: StepStatus[]; finished: boolean };

const OPEN = new Set(["pending", "running"]);

/** Whether trying a step again can help: it failed with a retryable error, or a run stopped with it open. */
export const canRetry = (state: string | null, error: StepError | null) =>
  (state === "failed" && !!error?.retryable) || OPEN.has(state ?? "");

export function fileStatus(f: FileRow): FileStatus {
  const steps: StepStatus[] = [{ step: "upload", state: f.uploadState as StepStatus["state"], error: null }];
  for (const s of STEPS) {
    const state = f[`${s}State`];
    if (state != null) steps.push({ step: s, state: state as StepStatus["state"], error: f[`${s}Error`] });
  }
  // upload pending: the browser is still sending the bytes; no run yet. A file that could not be read leaves its later
  // steps pending for good (they need its text), so it is finished too
  const unread = f.extractState === "failed" || f.extractState === "no_text";
  const finished =
    f.uploadState === "failed" || (f.uploadState === "stored" && (unread || !steps.some((s) => OPEN.has(s.state))));
  return { fileId: f.id, at: f.updatedAt.getTime(), steps, finished };
}

/** A file's processing states: its status now, then (while its run is live) each step's state as the run writes
 *  it, numbered by its index in the run's stream so a reconnect resumes after lastEventId; then "end". The file
 *  router's `events` subscription yields these (tRPC over server-sent events). */
export type FileStreamEvent =
  | { type: "snapshot"; status: FileStatus }
  | { type: "state"; id: number; event: FileEvent }
  | { type: "end"; fileId: string };

export async function* fileEvents(
  f: FileRow,
  lastEventId?: number,
  signal?: AbortSignal,
): AsyncGenerator<FileStreamEvent> {
  const status = fileStatus(f);
  yield { type: "snapshot", status };
  if (status.finished || f.uploadState !== "stored" || !f.runId) {
    yield { type: "end", fileId: f.id };
    return;
  }
  // the row is the one record of progress: polled every 2 s, each change of a step is sent
  let next = lastEventId != null && lastEventId >= 0 ? lastEventId + 1 : 0;
  const seen = new Map(status.steps.map((x) => [x.step, x.state]));
  while (!signal?.aborted) {
    await new Promise((r) => setTimeout(r, 2000));
    const row = await fileById(f.id);
    if (!row) break;
    const now = fileStatus(row);
    for (const x of now.steps) {
      if (seen.get(x.step) === x.state) continue;
      seen.set(x.step, x.state);
      yield { type: "state", id: next++, event: { fileId: f.id, ...x, at: now.at } };
    }
    // a run that died leaves its step "running" and the row unwritten: stop watching after 15 minutes of that
    if (now.finished || Date.now() - row.updatedAt.getTime() > 15 * 60_000) break;
  }
  if (!signal?.aborted) yield { type: "end", fileId: f.id };
}

// ---- a user's own files (the file router): owner only ----

/** The file, if it is this user's. Anything else reads as missing. */
async function own(a: Signed, id: string) {
  const f = await fileById(id);
  return f && f.workspaceId === a.workspace.id && f.ownerId === a.user.id ? f : null;
}

/** A private file: read and searchable by its owner only. */
export const startUpload = async (a: Signed, input: FileInput) => {
  await checkSpend(a.user); // its processing is model work for the uploader
  return createUpload({ workspaceId: a.workspace.id, userId: a.user.id }, input, {
    steps: STEPS,
    scopes: [`user:${a.user.id}`],
  });
};

/** Step 2 of upload, for every file whoever started it: the browser says the bytes are sent; checked in the store,
 *  then the steps the file needs start as a workflow run. The uploader is the owner. null when not this user's. */
export async function finishUpload(a: Signed, id: string) {
  const f = await own(a, id);
  if (!f) return null;
  if (f.uploadState !== "pending") return fileStatus(f); // stored already (a second call), failed, or deleting
  await checkSpend(a.user); // checked again where processing starts: an upload begun under the allowance waits
  const d = appDeps();
  const head = await d.store.head(keys.original(id));
  if (!head) throw new Error("the file has not reached the store");
  if (head.size > MAX_SIZE) {
    await d.store.deletePrefix(keys.dir(id));
    await setUploaded(id, "failed", head.size);
    throw new Error("file too large");
  }
  // only the call that moves it pending -> stored starts the run (and meters the bytes): two calls at once start one
  if (await setUploaded(id, "stored", head.size)) {
    meter(
      { kind: "storage", model: "r2", quantity: { bytes: head.size, files: 1 } },
      { workspaceId: f.workspaceId, userId: a.user.id, task: "upload", ref: `file:${id}` },
    );
    await flushUsage();
    if (STEPS.some((s) => f[`${s}State`] === "pending")) await startProcessing(id);
  }
  return fileStatus((await fileById(id))!);
}

export const listMyFiles = (a: Signed) => filesOfOwner(a.workspace.id, a.user.id);

export async function openFile(a: Signed, id: string) {
  const f = await own(a, id);
  return f ? fileView(f) : null;
}

/** The live status of the user's own file (the events route); null when it is not theirs. */
export async function myFileEvents(a: Signed, id: string, lastEventId?: number, signal?: AbortSignal) {
  const f = await own(a, id);
  return f ? fileEvents(f, lastEventId, signal) : null;
}

export async function reprocessFile(a: Signed, id: string, steps?: Step[]) {
  const f = await own(a, id);
  if (!f) return null;
  await checkSpend(a.user); // a rerun is model work
  return rerun(f, steps);
}

/** null when the file is not this user's; "busy" while a run still works on it. */
export async function deleteFile(a: Signed, id: string): Promise<Removed | null> {
  return (await own(a, id)) ? removeFile(id) : null;
}

export { appDeps, appExtractors, dbRows } from "./deps";
export { isRetryable } from "./errors";
export {
  type Deps,
  type FileEvent,
  type FileRows,
  keys,
  runFile,
  runStep,
  STEP_TIMEOUT,
  StepTimeout,
} from "./pipeline";
