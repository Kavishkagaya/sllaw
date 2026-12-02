// d1 (library-cloudflare #106): fetch every page in test/baseline.json from this page's origin and compare it with the
// baseline, field by field, with the normalization baseline.json was taken with: text = textContent with runs of
// whitespace as one space, trimmed; JSON-LD parsed and re-serialised with sorted keys; hashes SHA-256 hex.
// Run in a browser tab on the site under test, with the baseline as window.__base (a JSON string):
//   agent-browser eval "window.__base = <baseline json>" ; agent-browser eval "$(cat compare.js)"
(async () => {
  const B = JSON.parse(window.__base);
  const norm = (s) => (s || "").replace(/\s+/g, " ").trim();
  const sortKeys = (v) =>
    Array.isArray(v)
      ? v.map(sortKeys)
      : v && typeof v === "object"
        ? Object.fromEntries(
            Object.keys(v)
              .sort()
              .map((k) => [k, sortKeys(v[k])]),
          )
        : v;
  const sha = async (s) =>
    [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))]
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  const FIELDS = [
    "status",
    "location",
    "title",
    "description",
    "canonical",
    "jsonld",
    "crumbs",
    "h1",
    "articleHash",
    "mainHash",
    "links",
  ];
  const diffs = [];
  // window.__from / window.__to: only that slice of the baseline's pages (a slice of ~70 finishes inside the browser tool's wait)
  const q = B.pages.slice(window.__from ?? 0, window.__to ?? B.pages.length);
  const one = async (b) => {
    const r = await fetch(b.url, { redirect: "manual" });
    const d = new DOMParser().parseFromString(await r.text(), "text/html");
    const art = d.querySelector("article");
    const main = d.querySelector("main");
    const now = {
      status: r.status,
      location: r.headers.get("location"),
      title: norm(d.title),
      description: d.querySelector('meta[name="description"]')?.content ?? null,
      canonical: d.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? null,
      jsonld: [...d.querySelectorAll('script[type="application/ld+json"]')].map((s) =>
        JSON.stringify(sortKeys(JSON.parse(s.textContent))),
      ),
      crumbs: norm(d.querySelector('nav[aria-label="Breadcrumb"]')?.textContent),
      h1: norm(d.querySelector("h1")?.textContent),
      articleHash: art ? await sha(norm(art.textContent)) : null,
      mainHash: main ? await sha(norm(main.textContent)) : null,
      links: main
        ? [...main.querySelectorAll("a[href]")]
            .map((a) => a.getAttribute("href"))
            .filter((h) => h.startsWith("/library")).length
        : 0,
    };
    for (const f of FIELDS)
      if (JSON.stringify(now[f]) !== JSON.stringify(b[f])) diffs.push({ url: b.url, field: f, was: b[f], now: now[f] });
  };
  // paced for hulft.app's rate limit (20 requests per 10 s per IP): window.__conc workers, window.__delay ms apart
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  await Promise.all(
    Array.from({ length: window.__conc ?? 6 }, async () => {
      while (q.length) {
        await one(q.shift());
        if (window.__delay) await sleep(window.__delay);
      }
    }),
  );
  const sitemaps = {};
  for (const [p, s] of Object.entries(B.sitemaps)) {
    if (!p.startsWith("/library/") || (window.__from ?? 0) > 0) continue;
    const r = await fetch(p, { redirect: "manual" });
    const locs = [...(await r.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) =>
      m[1].replace("https://hulft.app", ""),
    );
    sitemaps[p] = {
      status: r.status,
      count: locs.length,
      was: s.count,
      same: (await sha(locs.join("\n"))) === s.locsHash,
    };
  }
  window.__diffs = JSON.stringify({ diffs, sitemaps });
  const byField = {};
  for (const x of diffs) byField[x.field] = (byField[x.field] ?? 0) + 1;
  return `pages ${B.pages.length}, differing fields ${JSON.stringify(byField)}, sitemaps ${JSON.stringify(sitemaps)}`;
})();
