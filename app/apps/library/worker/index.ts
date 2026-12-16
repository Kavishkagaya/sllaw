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

const LAW_SLUG = /^(?:(?:act|law)-\w+-\d{4}|(?:cap|cap1956|amendment|constitution)-[\w@]+)$/;

// A page with the bar is not the object in R2: its ETag carries this mark, so a copy a browser cached before the bar
// (or with an older one) is sent again in full instead of a 304. Change it when the bar changes.
const BAR_MARK = "-ask1";
export const barEtag = (etag: string) => etag.replace(/"$/, `${BAR_MARK}"`);
/** The conditions R2 is asked with for a page that gets the bar: an If-None-Match with the mark is the object's own
 *  ETag again; one without it (cached before the bar) and If-Modified-Since are dropped, so the body comes. */
export function barConditions(h: Headers) {
  const out = new Headers(h);
  out.delete("if-modified-since");
  const inm = h.get("if-none-match");
  if (inm?.includes(`${BAR_MARK}"`)) out.set("if-none-match", inm.replaceAll(`${BAR_MARK}"`, '"'));
  else out.delete("if-none-match");
  return out;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The question bar a section page gets as it is served (guest-questions): a plain form to the app's public chat page
 *  (/ask, on the same host), fixed to the bottom of the screen in place of the phone's sign-up bar. Only for a section
 *  page (/library/<law>/<section>) and only for a signed-out reader (Clerk's __client_uat cookie is 0 or missing);
 *  null for any other path. Inline styles: the page's stylesheet was built without these classes. */
export function askBar(pathname: string): string | null {
  const m = pathname.match(/^\/library\/([\w@-]+)\/([^/]+)$/);
  // a law's page only (the slugs apps/web's lib/public-law keyOf reads), never a listing such as /library/acts/1995
  if (!m || !LAW_SLUG.test(m[1]!) || m[2]!.endsWith(".xml")) return null;
  let label: string;
  try {
    label = decodeURIComponent(m[2]!);
  } catch {
    return null;
  }
  const what = /^\d/.test(label)
    ? `${/^(constitution|amendment)/.test(m[1]!) ? "Article" : "Section"} ${label}`
    : label;
  const section = esc(`${m[1]}/${label}`);
  const ask = esc(`Ask about ${what}…`);
  return `<form id="hulft-ask" action="/ask" method="get" hidden style="position:fixed;left:0;right:0;bottom:0;z-index:40;padding:28px 12px max(12px,env(safe-area-inset-bottom));background:linear-gradient(to top,var(--background) 55%,transparent)"><div style="max-width:680px;margin:0 auto"><div style="display:flex;align-items:flex-end;gap:8px;border:1px solid var(--input);background:var(--card);border-radius:12px;padding:8px 8px 8px 16px;box-shadow:0 18px 50px -20px rgb(22 20 15/.55)"><input type="hidden" name="section" value="${section}"><textarea name="q" rows="1" maxlength="2000" required placeholder="${ask}" aria-label="${ask}" style="field-sizing:content;flex:1;resize:none;background:transparent;border:0;outline:0;font:inherit;font-size:16px;padding:6px 0;min-height:36px;max-height:160px;color:inherit"></textarea><button aria-label="Ask" style="width:36px;height:36px;border:0;border-radius:8px;background:var(--primary);color:var(--primary-foreground);font-size:18px;cursor:pointer">&#8593;</button></div><p style="font-size:12px;color:var(--muted-foreground);margin:6px 0 0;text-align:center">No account needed. Answers cite the law.</p></div></form><style>body:has(#hulft-ask:not([hidden])) div.sticky.bottom-0{display:none}body:has(#hulft-ask:not([hidden])){padding-bottom:110px}</style><script>(function(){var f=document.getElementById("hulft-ask");if(/(?:^|; )__client_uat=[1-9]/.test(document.cookie))return f.remove();f.hidden=false;f.querySelector("textarea").addEventListener("keydown",function(e){if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();f.requestSubmit()}})})()</script>`;
}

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
    const bar = askBar(url.pathname);
    const obj = key ? await env.PAGES.get(key, { onlyIf: bar ? barConditions(req.headers) : req.headers }) : null;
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
      etag: bar ? barEtag(obj.httpEtag) : obj.httpEtag,
      "x-content-type-options": "nosniff",
      // as Vercel's pages carry it (the proxy does not add one)
      "strict-transport-security": "max-age=63072000",
    });
    if (!("body" in obj)) return new Response(null, { status: 304, headers });
    const res = new Response(req.method === "HEAD" ? null : (obj as R2ObjectBody).body, { headers });
    return bar && req.method === "GET"
      ? new HTMLRewriter().on("body", { element: (e) => void e.append(bar, { html: true }) }).transform(res)
      : res;
  },
} satisfies ExportedHandler<Env>;
