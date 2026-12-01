import { Geist_Mono, Instrument_Sans, Source_Serif_4 } from "next/font/google";
import { SiteFooter, SiteHeader } from "@/components/public/site";
import { Providers } from "./providers";
import "./globals.css";

// The library's root: the app's root layout (apps/web/app/layout.tsx) and its public layout in one, the same fonts,
// titles and header, so a page reads as it did on hulft.app.
const sans = Instrument_Sans({ subsets: ["latin"], variable: "--font-sans" });
const serif = Source_Serif_4({ subsets: ["latin"], variable: "--" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const metadata = {
  title: { default: "Hulft · Your AI colleague for Sri Lankan law", template: "%s · Hulft" },
  description: "Hulft answers from the Constitution and Acts of Sri Lanka as they stand, cited to the section.",
  applicationName: "Hulft",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable} ${mono.variable}`} suppressHydrationWarning>
      <body className="antialiased">
        <Providers>
          <div className="min-h-svh bg-background text-foreground">
            <SiteHeader />
            {children}
            <SiteFooter />
          </div>
        </Providers>
      </body>
    </html>
  );
}
