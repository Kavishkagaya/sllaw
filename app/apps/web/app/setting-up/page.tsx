import { redirect } from "next/navigation";
import { AccountPending } from "@/components/account-pending";
import { localPath } from "@/lib/local-path";
import { serverApi } from "@/trpc/server";

// The full-screen wait right after sign-up: a page that found the account not in our database yet sent the lawyer
// here (trpc/server.ts); it looks again every 2 s and goes back to that page once the account and its workspace are
// in (signup-pending #97).
export default async function SettingUpPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const back = localPath(next, "/cases/new");
  const me = await (await serverApi()).user.me().catch(() => null);
  if (me?.workspaces.length) redirect(back);
  return <AccountPending />;
}
