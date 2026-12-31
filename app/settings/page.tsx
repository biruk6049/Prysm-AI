import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { client, verifiedMember } from "../../lib/account";
import { access } from "../../lib/billing";
import { readSettings } from "../../lib/settings/store";
import { SettingsScreen } from "../../components/settings/screen";

export const metadata = { title: "Settings · Prysm", robots: { index: false } };

export default async function SettingsPage() {
  const user = await verifiedMember(await client(true));
  if (!user) redirect("/login?next=/settings");
  const [initial, billing] = await Promise.all([
    readSettings(user.id).catch(() => null), access(user.id),
  ]);
  if (!initial) return (
    <div className="panel info" style={{ margin: "10vh auto", maxWidth: 460 }}>
      <h1>Settings unavailable</h1>
      <p>Your saved preferences are unchanged.</p>
      <a className="primary" href="/settings">Retry</a>
      <a href="/app">Back to workspace</a>
    </div>
  );
  if (!initial.revision) {
    const chosen = (await cookies()).get("prysm-theme")?.value;
    if (chosen === "light" || chosen === "dark") initial.preferences.theme = chosen;
  }
  return <SettingsScreen initial={initial} email={user.email || ""} plan={billing.plan}
    provider={user.id.includes(":") ? user.id.split(":")[0] : "supabase"} />;
}
