// files.hulft.app (public-law #99): serves files from the private R2 bucket `sllaw` through Cloudflare's CDN, only
// those the app has signed. The bucket itself is never public: a link is files.hulft.app/<key>?s=<sig>, where sig is
// base64url(HMAC-SHA256(FILES_SIGNING_SECRET, key)); the app signs only what a page may show (the official PDFs on
// the public library pages), so lankalaw's files, extractions and tree/ are a 404 whatever the URL. A file is read
// from R2 once per Cloudflare location and served from the cache after (content-hash names never change).
// Bindings: LAW (R2 bucket sllaw), FILES_SIGNING_SECRET (secret). Deployed from the Cloudflare dashboard.

const notFound = () => new Response("Not found", { status: 404, headers: { "cache-control": "public, max-age=300" } });

const b64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function signed(key, sig, secret) {
  if (!secret || !sig || !/^[\w-]{43}$/.test(sig)) return false;
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "verify",
  ]);
  return crypto.subtle.verify("HMAC", k, b64url(sig), new TextEncoder().encode(key)); // constant-time
}

export default {
  async fetch(req, env, ctx) {
    if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
    const url = new URL(req.url);
    const key = decodeURIComponent(url.pathname.slice(1));
    if (!key || key.includes("..") || !(await signed(key, url.searchParams.get("s"), env.FILES_SIGNING_SECRET)))
      return notFound();
    const cacheKey = new Request(url.toString(), { method: "GET" });
    const hit = await caches.default.match(cacheKey);
    if (hit) return hit;
    const obj = await env.LAW.get(key);
    if (!obj) return notFound();
    const res = new Response(obj.body, {
      headers: {
        "content-type": key.endsWith(".pdf") ? "application/pdf" : obj.httpMetadata?.contentType || "application/octet-stream",
        "content-disposition": "inline",
        "cache-control": "public, max-age=31536000, immutable",
        "x-content-type-options": "nosniff",
        etag: obj.httpEtag,
      },
    });
    ctx.waitUntil(caches.default.put(cacheKey, res.clone()));
    return req.method === "HEAD" ? new Response(null, { status: res.status, headers: res.headers }) : res;
  },
};
