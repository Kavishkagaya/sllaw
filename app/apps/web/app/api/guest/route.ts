import { guestRoute } from "@sllaw/api";
import { after } from "next/server";
import { keyOf } from "@/lib/public-law";

// a visitor's one question (guest-questions): public, no session (proxy.ts)
export const POST = (req: Request) => guestRoute(req, after, keyOf);
