// The one place a shared component gets its Link from: Next's in this app. apps/library maps this module to its own
// plain <a> (apps/library/link.tsx, tsconfig paths): a static page has no Next server behind it, so a prefetch or a
// client navigation there would only cost a Worker request (library-cloudflare #106).
export { default } from "next/link";
