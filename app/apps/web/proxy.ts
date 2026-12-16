import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { INDEXNOW_KEY } from "@/lib/public-law";

// Every page needs a session except the public site (/, pricing, coverage, privacy, terms, contact), sign-in, sign-up,
// the Clerk webhook and the contact form's send; procedures still check auth (api: signedUser).
const isPublic = createRouteMatcher([
  "/",
  "/pricing",
  "/coverage",
  "/privacy",
  "/terms",
  "/contact",
  "/ask", // a visitor's question and its answer (guest-questions)
  "/api/guest",
  "/library(.*)",
  "/sitemap.xml",
  "/robots.txt",
  `/${INDEXNOW_KEY}.txt`,
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/api/webhooks(.*)",
  "/api/trpc/contact", // the public contact form's one procedure (proper-website); exact, not a batch with others
]);

// signInUrl here too: the proxy never sees ClerkProvider's props and would send a signed-out visitor to Clerk's hosted page
// x-path: the page asked for, so a server call that finds the account not ready can send the lawyer back to it
// (trpc/server.ts, signup-pending #97)
export default clerkMiddleware(
  async (auth, req) => {
    if (!isPublic(req)) await auth.protect();
    const headers = new Headers(req.headers);
    headers.set("x-path", req.nextUrl.pathname + req.nextUrl.search);
    // a public page never sends a signed-in lawyer to the welcome tour (trpc/server.ts, proper-website)
    if (isPublic(req)) headers.set("x-public", "1");
    else headers.delete("x-public");
    const res = NextResponse.next({ request: { headers } });
    // keep staging out of search results (its /library and the Clerk webhook are outside Cloudflare Access) (cloudflare-move #109)
    if (req.headers.get("host")?.startsWith("staging.")) res.headers.set("x-robots-tag", "noindex");
    return res;
  },
  { signInUrl: "/sign-in", signUpUrl: "/sign-up" },
);

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
