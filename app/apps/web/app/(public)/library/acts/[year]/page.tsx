import { YearPage } from "../../listings";

export default async function Page({ params }: { params: Promise<{ year: string }> }) {
  return <YearPage kind="acts" year={(await params).year} />;
}
