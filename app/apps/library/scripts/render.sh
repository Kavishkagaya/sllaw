#!/usr/bin/env bash
# Render the library and upload what changed (library-cloudflare #106). On ampere, from /var/tmp/e19309/app:
#   bash apps/library/scripts/render.sh                       # every law (a full render, ~40 min)
#   bash apps/library/scripts/render.sh act:11/1995,law:2/1974  # these laws' pages, with every list and sitemap
# The nightly publish runs it with the laws it changed (etl/v2/downstream.py). The build output is deleted after
# the upload: shared hosts store nothing (CLAUDE.md).
set -euo pipefail
umask 077   # the build log in /tmp is on a shared host
cd "$(dirname "$0")/.."
export PATH=/var/tmp/e19309/node/bin:$PATH
set -a; . /var/tmp/e19309/library.env; set +a
[ -f /var/tmp/e19309/library-r2.env ] && { set -a; . /var/tmp/e19309/library-r2.env; set +a; }
# a render from ampere is production: the changed pages go to IndexNow (publish.ts), the nightly path included
export LIBRARY_LAWS="${1:-}" NODE_ENV=production LIBRARY_INDEXNOW=1
# the build output goes once it is uploaded; a failed step keeps it, so the upload can be re-run alone
# (pnpm exec tsx scripts/publish.ts) instead of rendering again (2026-12-01: a refused upload cost a full render)
trap 'if [ $? -eq 0 ]; then rm -rf out .next/server .next/cache/fetch-cache; else echo "kept out/ for a retry: pnpm exec tsx scripts/publish.ts"; fi' EXIT
pnpm exec next build > /tmp/library-build.log 2>&1 || { tail -30 /tmp/library-build.log; exit 1; }
grep -E "Generating static pages .*\(([0-9]+)/\1\)" /tmp/library-build.log | tail -1
pnpm exec tsx scripts/publish.ts
