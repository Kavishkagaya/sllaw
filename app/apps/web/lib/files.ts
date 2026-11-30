import { createHmac } from "node:crypto";

/** A file's link on files.hulft.app (infra/files-worker): the private R2 bucket behind Cloudflare's cache, served only
 *  with this signature, so a page can show exactly the files the app signs (public-law #99: the official PDFs).
 *  Server only. null when LIBRARY_FILES_URL or LIBRARY_FILES_SECRET is unset (the page shows text only). */
export function fileUrl(key: string) {
  const base = process.env.LIBRARY_FILES_URL;
  const secret = process.env.LIBRARY_FILES_SECRET;
  if (!base || !secret) return null;
  const s = createHmac("sha256", secret).update(key).digest("base64url");
  return `${base}/${key.split("/").map(encodeURIComponent).join("/")}?s=${s}`;
}
