import { kindMetadata, YearsPage } from "../listings";

export const generateMetadata = () => kindMetadata("laws");

export default function Page() {
  return <YearsPage kind="laws" />;
}
