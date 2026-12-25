import { access } from "../../lib/billing";
import { readFileSync, readdirSync } from "node:fs";
import Workspace from "../../components/workspace";
import { redirect } from "next/navigation";
import { client, verifiedMember } from "../../lib/account";
export default async function Home() {
  const member = await verifiedMember(await client(true));
  if (!member) redirect("/login");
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
  const data = Object.fromEntries(
    readdirSync("public")
      .filter((n) => n.endsWith(".json"))
      .map((n) => [
        n.slice(0, -5),
        JSON.parse(readFileSync("public/" + n, "utf8")),
      ]),
  );
  return <Workspace plan={access(member.id).plan} data={data} user={user} />;
}
