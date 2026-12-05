// How a run of a file's steps starts. On Cloudflare the app Worker holds a binding to the files Worker's Workflow
// (apps/files, `FILES` in wrangler.jsonc): durable, retried steps. Elsewhere (local `pnpm dev`, scripts) the steps run
// once in this process, with no retries; a failed one offers "Try again" as usual.
import { appDeps } from "./deps";
import { runFile } from "./pipeline";

export type FilesWorkflow = { create(o: { id: string; params: { fileId: string } }): Promise<unknown> };

/** A Worker's bindings, from the global OpenNext keeps them in: read rather than imported, so nothing of Cloudflare's
 *  is loaded under Node or Bun (tests, the library's render). */
const binding = () =>
  (globalThis as unknown as Record<symbol, { env?: { FILES?: FilesWorkflow } } | undefined>)[
    Symbol.for("__cloudflare-context__")
  ]?.env?.FILES;

export async function startRun(runId: string, fileId: string) {
  const workflow = binding();
  if (workflow) {
    await workflow.create({ id: runId, params: { fileId } });
    return;
  }
  // a Worker without the binding would cut an in-process run off with the request
  if (globalThis.navigator?.userAgent === "Cloudflare-Workers") throw new Error("files: no FILES binding");
  void runFile(fileId, appDeps(), undefined, runId).catch((e) => console.error("files: run failed", fileId, e));
}
