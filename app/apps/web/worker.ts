// The app Worker's entry (wrangler.jsonc `main`): OpenNext's built handler, with the public landing served from the edge
// cache (lib/landing-cache.ts, proper-website d7). Bundled by wrangler after `opennextjs-cloudflare build`; outside the
// typecheck (tsconfig excludes it), since .open-next exists only after a build.
import handler from "./.open-next/worker.js";
import { cachedLanding, type EdgeCache } from "./lib/landing-cache";

type Ctx = { waitUntil(p: Promise<unknown>): void };

export default {
  fetch(req: Request, env: unknown, ctx: Ctx) {
    const cache = (caches as unknown as { default: EdgeCache }).default;
    return cachedLanding(
      req,
      (p) => ctx.waitUntil(p),
      cache,
      () => handler.fetch(req, env, ctx),
    );
  },
};
