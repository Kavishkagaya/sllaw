import type { NextConfig } from "next";

// The public library as static files (library-cloudflare #106): `next build` writes out/library/**.html, served from
// R2 by the Worker on hulft.app/library*, and out/_next/** (scripts, styles, fonts), deployed as the Worker's static
// assets and served at /library/_next/** (assetPrefix). LIBRARY_LAWS (comma-separated kb keys) renders only those
// laws' pages, with every list and sitemap; unset renders every law.
const config = {
  output: "export",
  assetPrefix: "/library",
  // the same build id every time, so a partial render's pages load the assets already deployed
  generateBuildId: async () => "library",
  images: { unoptimized: true },
  // a page that still fails after lib/library.ts's retries is tried again; 8 workers keep the corpus reads gentle
  experimental: { staticGenerationRetryCount: 2, cpus: 8 },
  transpilePackages: [
    "@sllaw/services",
    "@sllaw/api",
    "@sllaw/ai",
    "@sllaw/usage",
    "@sllaw/office",
    "@sllaw/db",
    "@sllaw/etl_db",
    "@sllaw/search",
    "@sllaw/storage",
    "@sllaw/extract",
    "@sllaw/web",
  ],
  turbopack: {
    // Clerk's plain React SDK for the provider (app/providers.tsx): @clerk/nextjs's carries a server action, which a
    // static export can't have. The copy @clerk/nextjs itself depends on, so its hooks read the same provider.
    resolveAlias: {
      "@clerk/react":
        "../../node_modules/.pnpm/@clerk+react@6.17.8_react-dom@19.3.1_react@19.3.1__react@19.3.1/node_modules/@clerk/react",
    },
  },
} satisfies NextConfig;

export default config;
