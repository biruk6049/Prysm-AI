import { verifiedMember, signInRequired } from "../../../lib/account";
import { lookup, readyList } from "../../../lib/directory";
import { loadFeed } from "../../../lib/quotes";
export async function GET(req: Request) {
  const member = await verifiedMember();
  if (!member) return signInRequired();

  await readyList();
  const s = lookup(new URL(req.url).searchParams.get("s") || "")?.symbol;
  if (!s) return Response.json(null, { status: 404 });
  const feed = await loadFeed([s], false);
  return Response.json(feed.quotes[s] || null, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
