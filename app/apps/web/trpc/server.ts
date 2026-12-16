// tRPC in server components: the same router, called in-process with this request's session.
import { createCaller, createContext } from "@sllaw/api";
import { TRPCError } from "@trpc/server";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";

export const serverApi = cache(async () => {
  const h = await headers();
  const path = h.get("x-path") ?? "/dashboard"; // set by proxy.ts
  const caller = createCaller(await createContext({ headers: h }), {
    // right after sign-up the account may not be in our database yet: any page that needs it goes to the full-screen
    // wait, which comes back here once it is (signup-pending #97)
    onError: ({ error }) => {
      if (error.code === "PRECONDITION_FAILED" && !path.startsWith("/setting-up"))
        redirect(`/setting-up?next=${encodeURIComponent(path)}`);
    },
  });
  // a lawyer who has not seen the welcome tour sees it first, then comes back here (proper-website); not on /admin,
  // which answers 404 to anyone but an admin, tour or not
  if (!h.get("x-public") && !/^\/(welcome|setting-up|admin)\b/.test(path)) {
    const me = await caller.user.me();
    if (!me.user.onboardedAt) redirect(`/welcome?next=${encodeURIComponent(path)}`);
  }
  return caller;
});

/** A server call whose missing (or malformed id) result is the 404 page. */
export const orNotFound = <T>(p: Promise<T>): Promise<T> =>
  p.catch((e) => {
    if (e instanceof TRPCError && (e.code === "NOT_FOUND" || e.code === "BAD_REQUEST")) notFound();
    throw e;
  });
