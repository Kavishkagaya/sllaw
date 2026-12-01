import { INDEXNOW_KEY } from "@/lib/public-law";

// IndexNow's key file (indexnow-schema #102): the folder's name is the key, the body the key again.
export const dynamic = "force-static";
export const GET = () => new Response(INDEXNOW_KEY, { headers: { "content-type": "text/plain; charset=utf-8" } });
