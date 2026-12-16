// Guest questions (guest-questions): the shared Guest account every visitor's answer is metered to, and the
// per-address daily count. The account is seeded by migration 0013 (clerk_id "guest", user and workspace).
import { and, eq, gte, lt, sql } from "drizzle-orm";
import { db } from "./client";
import { guestAsks, users, workspaces } from "./schema";

export const GUEST_CLERK_ID = "guest";

/** The Guest user and workspace (one row each), or null before the migration ran. */
export async function guestAccount() {
  const [[user], [workspace]] = await Promise.all([
    db.select().from(users).where(eq(users.clerkId, GUEST_CLERK_ID)),
    db.select().from(workspaces).where(eq(workspaces.clerkId, GUEST_CLERK_ID)),
  ]);
  return user && workspace ? { user, workspace } : null;
}

/** Questions from this address hash since `since`. */
export async function guestAsksSince(ipHash: string, since: Date) {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(guestAsks)
    .where(and(eq(guestAsks.ipHash, ipHash), gte(guestAsks.at, since)));
  return r?.n ?? 0;
}

/** Records one question from this address hash, and deletes every row older than a day. */
export async function addGuestAsk(ipHash: string, now = new Date()) {
  await db.insert(guestAsks).values({ ipHash, at: now });
  await db.delete(guestAsks).where(lt(guestAsks.at, new Date(now.getTime() - 86_400_000)));
}
