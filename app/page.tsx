import { client, verifiedMember } from "../lib/account";
import { access, catalog } from "../lib/billing";
import Home from "./home";
export default async function Page() {
  const member = await verifiedMember(await client(true));
  return (
    <Home
      cfg={catalog(member?.id)}
      plan={member ? access(member.id).plan : null}
    />
  );
}
