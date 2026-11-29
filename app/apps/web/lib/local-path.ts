/** `next` as a path on this site, or `fallback`: resolved the way a browser would (tabs and newlines dropped, `\` as
 *  `/`, dot segments collapsed) and checked on what comes out, so nothing redirects off-site (signup-pending #97). */
export function localPath(next: string | undefined, fallback: string) {
  if (!next?.startsWith("/")) return fallback;
  try {
    const u = new URL(next, "http://local");
    const path = u.pathname + u.search;
    return u.origin === "http://local" && !path.startsWith("//") ? path : fallback;
  } catch {
    return fallback;
  }
}
