import { verifiedMember, signInRequired } from "../../../lib/account";
import { loadFeed } from "../../../lib/quotes";
export const dynamic = "force-dynamic";
export async function GET() {
  const member = await verifiedMember();
  if (!member) return signInRequired();

  return Response.json(await loadFeed(), {
    headers: { "Cache-Control": "private, max-age=10" },
  });
}
