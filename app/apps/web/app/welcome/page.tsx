import { redirect } from "next/navigation";
import { WelcomeTour } from "@/components/welcome-tour";
import { localPath } from "@/lib/local-path";
import { serverApi } from "@/trpc/server";

export const metadata = { title: "Welcome" };

// The welcome tour, once per lawyer (proper-website): sign-up sends them here, and so does any signed-in page while they
// have not finished or skipped it (trpc/server.ts), with the page they were going to as `next`.
export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const back = localPath(next, "");
  const me = await (await serverApi()).user.me();
  if (me.user.onboardedAt) redirect(back || "/dashboard");
  return <WelcomeTour next={back || null} />;
}
