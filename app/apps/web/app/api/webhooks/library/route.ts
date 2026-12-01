import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { after } from "next/server";
import { pingLaws } from "@/lib/indexnow";
import { LIBRARY, lawTag } from "@/lib/library";
import { keyOf, slugOf } from "@/lib/public-law";

// The nightly publish's last step (etl/v2/downstream.py, public-law d6): the laws it replaced, as kb keys. Their pages
// and the library's lists and sitemaps are marked stale and rebuilt on their next visit; every other page stays.
// Their pages are then sent to IndexNow from hulft.app (lib/indexnow.ts). Bearer LIBRARY_REVALIDATE_SECRET; a key that is not a published law is ignored.
export async function POST(req: Request) {
  const secret = process.env.LIBRARY_REVALIDATE_SECRET ?? "";
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  if (!secret || got.length !== want.length || !timingSafeEqual(got, want))
    return Response.json({ error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { keys?: unknown } | null;
  if (!Array.isArray(body?.keys) || body.keys.length > 20_000)
    return Response.json({ error: "keys: a list of law keys" }, { status: 400 });
  const keys = body.keys.filter((k): k is string => typeof k === "string" && keyOf(slugOf(k)) === k);
  for (const k of keys) revalidateTag(lawTag(k), "max");
  revalidateTag(LIBRARY, "max");
  after(() => pingLaws(keys)); // IndexNow, once the reply is sent (indexnow-schema d3)
  return Response.json({ revalidated: keys.length });
}
