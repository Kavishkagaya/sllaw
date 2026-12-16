import { SignUp } from "@clerk/nextjs";

// A new account sees the welcome tour first (proper-website), then goes back to the library page it signed up from
// (public-law d4: the section's "Sign up to see which"). Only a /library path is taken from the query, so it is no open
// redirect.
export default async function Page({ searchParams }: { searchParams: Promise<{ redirect_url?: string }> }) {
  const back = (await searchParams).redirect_url;
  const lib = back && /^\/library(\/[\w%.-]+){0,2}$/.test(back) ? back : null;
  const to = lib ? `/welcome?next=${encodeURIComponent(lib)}` : "/welcome";
  return (
    <div className="flex flex-col items-center gap-4">
      <SignUp forceRedirectUrl={to} />
      <p className="max-w-sm text-center text-xs text-muted-foreground">
        Hulft is a research tool, not legal advice. Answers can be wrong: check the cited source. You use it at your own
        risk.
      </p>
    </div>
  );
}
