import { client, verifiedMember } from "../lib/account";
import { access, catalog } from "../lib/billing";
import Home from "./home";
export default async function Page() {
  const member = await verifiedMember(await client(true));
  const plan = member ? (await access(member.id)).plan : null;
  return (
    <Home
      cfg={await catalog(member?.id)}
      plan={plan}
    />
  );
}
