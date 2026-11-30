import { libraryRows } from "@/lib/library";
import { YearPage, yearMetadata } from "../../listings";

export const revalidate = 604800;
// every year's list is built at deploy (public-law d6)
export async function generateStaticParams() {
  const years = new Set(
    (await libraryRows())
      .filter((r) => r.kind === "acts" && r.year && r.year <= new Date().getFullYear())
      .map((r) => String(r.year)),
  );
  return [...years].map((year) => ({ year }));
}

export async function generateMetadata({ params }: { params: Promise<{ year: string }> }) {
  return yearMetadata("acts", (await params).year);
}

export default async function Page({ params }: { params: Promise<{ year: string }> }) {
  return <YearPage kind="acts" year={(await params).year} />;
}
