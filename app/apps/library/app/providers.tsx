"use client";

import { ClerkProvider } from "@clerk/react"; // the copy @clerk/nextjs uses (next.config.ts)
import { ThemeProvider } from "next-themes";
import { TooltipProvider } from "@/components/ui/tooltip";
import { TRPCReactProvider } from "@/trpc/client";

// The same providers as the app's root layout, but the Clerk key is picked in the browser by host: one render serves
// hulft.app (production Clerk) and staging.hulft.app (development Clerk) (library-cloudflare decisions, 2026-12-01).
const KEYS: Record<string, string | undefined> = {
  "staging.hulft.app": process.env.NEXT_PUBLIC_CLERK_KEY_STAGING,
};
const keyFor = () =>
  (typeof window !== "undefined" && KEYS[window.location.host]) || process.env.NEXT_PUBLIC_CLERK_KEY_HULFT || "";

const appearance = {
  cssLayerName: "clerk",
  variables: {
    colorPrimary: "var(--primary)",
    colorPrimaryForeground: "var(--primary-foreground)",
    colorBackground: "var(--card)",
    colorForeground: "var(--foreground)",
    colorMutedForeground: "var(--muted-foreground)",
    colorMuted: "var(--muted)",
    colorInput: "var(--background)",
    colorInputForeground: "var(--foreground)",
    colorBorder: "var(--border)",
    colorRing: "var(--ring)",
    colorNeutral: "var(--foreground)",
    colorDanger: "var(--destructive)",
    fontFamily: "var(--font-sans)",
    borderRadius: "var(--radius)",
  },
};

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <ClerkProvider
        publishableKey={keyFor()}
        appearance={appearance}
        signInUrl="/sign-in"
        signUpUrl="/sign-up"
        signInFallbackRedirectUrl="/dashboard"
        afterSignOutUrl="/"
      >
        <TooltipProvider>
          <TRPCReactProvider>{children}</TRPCReactProvider>
        </TooltipProvider>
      </ClerkProvider>
    </ThemeProvider>
  );
}
