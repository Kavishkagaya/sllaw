// The little of `cloudflare:workers` this Worker uses (no @cloudflare/workers-types for one class).
declare module "cloudflare:workers" {
  export type WorkflowEvent<P> = { payload: P; instanceId: string };
  export type WorkflowStep = {
    do<T extends string>(
      name: string,
      config: {
        retries: { limit: number; delay: string; backoff: "constant" };
        timeout: string;
      },
      run: (ctx: { attempt: number }) => Promise<T>,
    ): Promise<T>;
  };
  export abstract class WorkflowEntrypoint<Env, P> {
    protected env: Env;
    abstract run(event: WorkflowEvent<P>, step: WorkflowStep): Promise<unknown>;
  }
}
