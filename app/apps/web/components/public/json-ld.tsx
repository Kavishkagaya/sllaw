import { ldJson } from "@/lib/public-law";

/** Structured data for search engines (indexnow-schema #102). */
export function JsonLd({ data }: { data: object }) {
  // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON built by us, `<` escaped (ldJson)
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(data) }} />;
}
