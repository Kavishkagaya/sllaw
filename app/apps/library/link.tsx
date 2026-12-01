import type { AnchorHTMLAttributes } from "react";

// Link in the library build (tsconfig paths map @/components/link here): a plain <a>. A static page has no Next server behind it, so a
// prefetch or a client navigation would only cost a Worker request (or a Vercel one, for links into the app).
type Props = AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string;
  prefetch?: boolean;
  scroll?: boolean;
  replace?: boolean;
};

export default function Link({ prefetch: _p, scroll: _s, replace: _r, ...props }: Props) {
  return <a {...props} />;
}
