import { SiteFooter, SiteHeader } from "@/components/public/site";

// The public site: open without a session (proxy.ts); a signed-in visitor gets "Open Hulft" in the header, decided in the
// browser so these pages can be cached.
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-svh bg-background text-foreground">
      <SiteHeader />
      {children}
      <SiteFooter />
    </div>
  );
}
