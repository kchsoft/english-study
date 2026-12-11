import { authorized } from "../server/auth";
import Phrasebook from "./phrasebook";
export default async function Page() {
  return <Phrasebook signedIn={await authorized()} />;
}
