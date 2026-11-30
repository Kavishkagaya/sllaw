import { YearsPage } from "../listings";

export const revalidate = 604800;

export default function Page() {
  return <YearsPage kind="laws" />;
}
