import { kindMetadata, YearsPage } from "../listings";

export const generateMetadata = () => kindMetadata("acts");

export default function Page() {
  return <YearsPage kind="acts" />;
}
