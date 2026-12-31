import { access } from "../../lib/billing";
import { hasAdminDb } from "../../lib/db";
import Workspace from "../../components/workspace";
import { redirect } from "next/navigation";
import { client, verifiedMember } from "../../lib/account";
import { readSettings } from "../../lib/settings/store";
export default async function Home() {
  const member = await verifiedMember(await client(true));
  if (!member) redirect("/login");
  const [{ plan }, settings] = await Promise.all([
    access(member.id), hasAdminDb ? readSettings(member.id).catch(() => null) : null,
  ]);
  const user = {
    id: member.id,
    email: member.email,
    user_metadata: {
      display_name:
        typeof member.user_metadata.display_name === "string"
          ? member.user_metadata.display_name.slice(0, 36)
          : "Member",
    },
  };
  return <Workspace plan={plan} user={user}
    preferences={settings?.revision ? settings.preferences : undefined}
    browserOnly={!hasAdminDb && member.id.startsWith("firebase:")} />;
}
