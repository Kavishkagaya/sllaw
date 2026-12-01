#!/usr/bin/env bash
# Deploy the library Worker with the assets of a full render, then upload every page (library-cloudflare #106).
# Run on ampere from /var/tmp/e19309/app when apps/library's look or code changes (a nightly render only uploads
# pages: its asset names are the same as long as the code is). Needs CLOUDFLARE_API_TOKEN (/var/tmp/e19309/neon.env).
set -euo pipefail
umask 077   # the build log in /tmp is on a shared host
cd "$(dirname "$0")/.."
export PATH=/var/tmp/e19309/node/bin:$PATH
set -a; . /var/tmp/e19309/library.env; . /var/tmp/e19309/neon.env; set +a
[ -f /var/tmp/e19309/library-r2.env ] && { set -a; . /var/tmp/e19309/library-r2.env; set +a; }
export NODE_ENV=production LIBRARY_LAWS=
# the build output goes once it is uploaded; a failed step keeps it, so the upload can be re-run alone
# (pnpm exec tsx scripts/publish.ts) instead of rendering again (2026-12-01: a refused upload cost a full render)
trap 'if [ $? -eq 0 ]; then rm -rf out deploy .next/server .next/cache/fetch-cache; else echo "kept out/ for a retry: pnpm exec tsx scripts/publish.ts"; fi' EXIT
pnpm exec next build > /tmp/library-build.log 2>&1 || { tail -30 /tmp/library-build.log; exit 1; }
rm -rf deploy && mkdir -p deploy/library && cp -r out/_next deploy/library/_next
pnpm exec tsx scripts/keep-assets.ts deploy/library   # the previous generation stays, so pages in R2 keep their scripts
wrangler deploy
pnpm exec tsx scripts/assets.ts deploy/library
pnpm exec tsx scripts/publish.ts
