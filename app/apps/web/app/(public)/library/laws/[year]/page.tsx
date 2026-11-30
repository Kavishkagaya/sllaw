import { YearPage } from "../../listings";

export default async function Page({ params }: { params: Promise<{ year: string }> }) {
  return <YearPage kind="laws" year={(await params).year} />;
}
