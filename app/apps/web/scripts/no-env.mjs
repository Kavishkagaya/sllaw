// A build made where .env files lie carries their values into the Worker (OpenNext's next-env.mjs), where they stand in
// for any variable the Worker lacks. Wrangler runs this before every deploy and refuses such a build (cloudflare-move
// #109, d9). Build for a hand deploy from a clean copy: docs/APP.md, "Hosting on Cloudflare".
import { readFileSync } from "node:fs";

const lines = readFileSync(".open-next/cloudflare/next-env.mjs", "utf8").split("\n").filter(Boolean);
if (lines.some((line) => !/^export const \w+ = \{\};$/.test(line))) {
  console.error(
    "This build holds values from an .env file: build from a clean copy (`git archive HEAD`), then deploy.",
  );
  process.exit(1);
}
