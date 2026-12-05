import type { NextConfig } from "next";

// Internal packages export TypeScript source; Next compiles them.
const config = {
  transpilePackages: [
    "@sllaw/api",
    "@sllaw/ai",
    "@sllaw/usage",
    "@sllaw/office",
    "@sllaw/services",
    "@sllaw/db",
    "@sllaw/etl_db",
    "@sllaw/search",
    "@sllaw/storage",
    "@sllaw/extract",
  ],
  experimental: {
    agentUpgrade: "security",
  },
} satisfies NextConfig;

export default config;
