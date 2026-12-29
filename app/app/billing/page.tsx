import { client, verifiedMember } from "../../../lib/account";
import { dashboard } from "../../../lib/billing";
import { dailyUsage } from "../../../lib/limits";
import { Billing } from "../../../components/memberships";
import { redirect } from "next/navigation";
export const metadata = {
  title: "My subscription · Prysm",
  robots: { index: false },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await verifiedMember(await client(true));
  if (!user) redirect("/login?next=/app/billing");
  const p = await searchParams;
  const [initial, used] = await Promise.all([dashboard(user.id), dailyUsage(user.id)]);
  return (
    <Billing
      passkey={user.id.startsWith("passkey:")}
      initial={initial}
      used={used}
      owner={user.id}
      selected={p.plan === "Pro" || p.plan === "Elite" ? p.plan : undefined}
      term={p.term === "yearly" ? "yearly" : "monthly"}
      currency={p.currency === "ETB" ? "ETB" : "USD"}
      reference={typeof p.ref === "string" ? p.ref : undefined}
    />
  );
}
