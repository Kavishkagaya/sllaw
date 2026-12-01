/// <reference path="./types.d.ts" />
// The library on Cloudflare (library-cloudflare #106): a Worker on hulft.app/library* and staging.hulft.app/library*.
// Scripts, styles and fonts (/library/_next/**) are the Worker's static assets: Cloudflare serves them before this code
// runs, free and without counting a request. Everything else under /library is a page or a sitemap rendered by
// apps/library on ampere and kept in the R2 bucket hulft-library under its path: /library/act-11-1995/32 is the object
// "library/act-11-1995/32.html", /library/sitemap/0.xml is "library/sitemap/0.xml" (keys decoded: "First Schedule").

interface Env {
  PAGES: R2Bucket;
}

const HTML = "text/html; charset=utf-8";

/** The object a path is kept under, or null when no page could live there. */
export function keyOf(pathname: string): string | null {
  let path: string;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (path.length > 1000) return null; // no law or section is near this long; a 9,000-character path made the Worker throw
  if (path !== "/library" && !path.startsWith("/library/")) return null;
  if (path.includes("..") || path.includes("//") || path.includes("\\") || path.endsWith("/")) return null;
  return path.endsWith(".xml") ? path.slice(1) : `${path.slice(1)}.html`;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method !== "GET" && req.method !== "HEAD")
      return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });
    const url = new URL(req.url);
    // /library/x/ → /library/x, as the site has always answered (Next's default)
    if (url.pathname.length > "/library".length && url.pathname.endsWith("/"))
      return Response.redirect(`${url.origin}${url.pathname.replace(/\/+$/, "")}${url.search}`, 308);
    const key = keyOf(url.pathname);
    const obj = key ? await env.PAGES.get(key, { onlyIf: req.headers }) : null;
    if (!obj) {
      const missing = await env.PAGES.get("library/404.html");
      return new Response(req.method === "HEAD" ? null : missing?.body, {
        status: 404,
        headers: { "content-type": HTML, "cache-control": "no-store" },
      });
    }
    const headers = new Headers({
      "content-type": key?.endsWith(".xml") ? "application/xml; charset=utf-8" : HTML,
      // browsers keep a page five minutes, then ask again (a 304 when it has not changed)
      "cache-control": "public, max-age=300",
      etag: obj.httpEtag,
      "x-content-type-options": "nosniff",
      // as Vercel's pages carry it (the proxy does not add one)
      "strict-transport-security": "max-age=63072000",
    });
    if (!("body" in obj)) return new Response(null, { status: 304, headers });
    return new Response(req.method === "HEAD" ? null : (obj as R2ObjectBody).body, { headers });
  },
} satisfies ExportedHandler<Env>;
