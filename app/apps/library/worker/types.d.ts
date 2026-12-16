// The few Workers runtime types worker/index.ts uses (the full @cloudflare/workers-types is not installed: no
// downloads without a yes, CLAUDE.md). Shapes from developers.cloudflare.com/r2/api/workers/workers-api-reference.
interface R2Object {
  httpEtag: string;
}
interface R2ObjectBody extends R2Object {
  body: ReadableStream;
}
interface R2Bucket {
  get(key: string): Promise<R2ObjectBody | null>;
  // with onlyIf, an object whose ETag matches comes back without its body (the reader has it: a 304)
  get(key: string, options: { onlyIf: Headers }): Promise<R2ObjectBody | R2Object | null>;
}
interface ExportedHandler<Env> {
  fetch(req: Request, env: Env): Promise<Response>;
}
// HTMLRewriter (developers.cloudflare.com/workers/runtime-apis/html-rewriter): only `append` on an element is used
interface RewrittenElement {
  append(content: string, options?: { html?: boolean }): RewrittenElement;
}
declare class HTMLRewriter {
  on(selector: string, handlers: { element?(e: RewrittenElement): void }): HTMLRewriter;
  transform(res: Response): Response;
}
