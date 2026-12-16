// The public landing (/) from Cloudflare's cache (proper-website d7). The page is the same for everyone (a signed-in
// visitor's header button is decided in the browser) but renders per request (its coverage counts read the corpus), so
// the app Worker keeps one rendered copy per host for an hour in the data centre's cache (the Workers Cache API) and
// serves that. Not ISR: nothing is written anywhere but the edge cache, and a deploy's new copy is in within the hour.

/** What a Worker's `caches.default` offers: enough for this and a fake in tests. */
export type EdgeCache = {
  match(key: Request): Promise<Response | undefined>;
  put(key: Request, res: Response): Promise<void>;
};

export const LANDING_TTL = 3600; // seconds; the coverage counts behind it are cached an hour too (services/corpus.ts)

/** A landing request: GET / with no query (a query is someone's tracking tag or a probe: rendered as usual). */
export const isLanding = (req: Request) => {
  const u = new URL(req.url);
  return req.method === "GET" && u.pathname === "/" && !u.search && !req.headers.has("rsc"); // rsc: Next's flight request
};

/** For the browser: always ask again (the edge copy is what is cached, not the visitor's). */
const fresh = (res: Response) => {
  const out = new Response(res.body, res);
  out.headers.set("cache-control", "public, max-age=0, must-revalidate");
  return out;
};

export async function cachedLanding(
  req: Request,
  waitUntil: (p: Promise<unknown>) => void,
  cache: EdgeCache,
  render: () => Promise<Response>,
): Promise<Response> {
  if (!isLanding(req)) return render();
  const key = new Request(new URL("/", req.url).toString());
  const hit = await cache.match(key);
  if (hit) return fresh(hit);
  const res = await render();
  // only a plain good page is kept: never one that sets a cookie (a session) or redirects
  const html = res.headers.get("content-type")?.startsWith("text/html");
  if (res.status !== 200 || !html || res.headers.has("set-cookie")) return res;
  const kept = new Response(res.clone().body, res);
  kept.headers.set("cache-control", `public, max-age=${LANDING_TTL}`);
  waitUntil(cache.put(key, kept).catch((err) => console.error("landing cache put failed", err)));
  return fresh(res);
}
