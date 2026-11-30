import { AzPage, kindMetadata } from "../listings";

export const revalidate = 604800;
export const generateMetadata = () => kindMetadata("revised-1980");

export default function Page() {
  return <AzPage kind="revised-1980" />;
}
