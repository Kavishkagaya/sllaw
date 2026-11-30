import { kindMetadata, YearsPage } from "../listings";

export const revalidate = 604800;
export const generateMetadata = () => kindMetadata("acts");

export default function Page() {
  return <YearsPage kind="acts" />;
}
