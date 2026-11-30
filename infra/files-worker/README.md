# files.hulft.app

A Cloudflare Worker (`worker.js`) in front of the private R2 bucket `sllaw`: it serves a file only with the app's
signature (`?s=`), and caches it at Cloudflare's edge. Deployed by hand in the Cloudflare dashboard (Workers & Pages →
`hulft-files`): paste `worker.js`, binding `LAW` = R2 bucket `sllaw`, secret `FILES_SIGNING_SECRET` (the same value as
the app's `LIBRARY_FILES_SECRET` in Vercel), custom domain `files.hulft.app`. The app signs links in
`app/apps/web/lib/files.ts`; its test runs this file against that signer.
