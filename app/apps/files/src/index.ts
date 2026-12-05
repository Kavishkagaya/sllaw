// One step per pipeline: extract first, then categorize and index side by side (they read only its text). runStep (the
// app's own) stays the only writer of step state, and the app reads the row for progress. A step that throws is retried
// (it throws only for an error worth another try); one cut off is claimed back by the same run.

import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import type { Step } from "@sllaw/db";
import { appDeps, runStep } from "@sllaw/services/files-worker";

type Params = { fileId: string };

const MAX_RETRIES = 2; // 3 attempts; after the last the step is recorded failed (the user retries it from the UI)

export class FileWorkflow extends WorkflowEntrypoint<unknown, Params> {
  async run(event: WorkflowEvent<Params>, step: WorkflowStep) {
    const { fileId } = event.payload;
    const runId = event.instanceId;
    const one = (s: Step) =>
      step.do(
        s,
        { retries: { limit: MAX_RETRIES, delay: "10 seconds", backoff: "constant" }, timeout: "6 minutes" },
        async (ctx) => {
          const r = await runStep(fileId, s, appDeps(), { retriesLeft: ctx.attempt <= MAX_RETRIES, runId });
          console.log("file step", s, fileId, "attempt", ctx.attempt, String(r));
          return String(r);
        },
      );
    const extract = await one("extract");
    const [categorize, index] = await Promise.all([one("categorize"), one("index")]);
    return { extract, categorize, index };
  }
}

export default { fetch: () => new Response(null, { status: 404 }) };
