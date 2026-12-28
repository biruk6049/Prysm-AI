import { client, verifiedMember } from "../../lib/account";
import { access, catalog } from "../../lib/billing";
import { Plans } from "../../components/memberships";
export const metadata = {
  title: "Free, Pro and Elite plans · Prysm",
  description:
    "Compare daily allowances, membership periods and prices in ETB or USD.",
};
export default async function Pricing() {
  const user = await verifiedMember(await client(true));
  const plan = user ? (await access(user.id)).plan : null;
  return (
    <Plans cfg={await catalog(user?.id)} plan={plan} />
  );
}
