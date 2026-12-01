#!/usr/bin/env bash
# Deploy the Worker's code alone, with no render (library-cloudflare #106): the assets are the live ones, fetched back by
# keep-assets.ts, and the pages stay in R2. For a change in worker/index.ts or wrangler.jsonc; a change to the pages'
# look or code goes through deploy.sh. On ampere, from /var/tmp/e19309/app. Needs CLOUDFLARE_API_TOKEN (neon.env).
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
export PATH=/var/tmp/e19309/node/bin:$PATH
set -a; . /var/tmp/e19309/library.env; . /var/tmp/e19309/neon.env; . /var/tmp/e19309/library-r2.env; set +a
trap 'rm -rf deploy' EXIT
rm -rf deploy && mkdir -p deploy/library
pnpm exec tsx scripts/keep-assets.ts deploy/library
wrangler deploy
