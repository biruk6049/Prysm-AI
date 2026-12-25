import { verifiedMember, signInRequired } from "../../../lib/account";
import { readyList } from "../../../lib/directory";
import { assets } from "../../../lib/market";
export async function GET() {
  const member = await verifiedMember();
  if (!member) return signInRequired();

  const list = await readyList();
  const rows = [...list.values()].sort(
    (a, b) =>
      (assets.indexOf(a.symbol) + 1 || 99) -
        (assets.indexOf(b.symbol) + 1 || 99) ||
      a.symbol.localeCompare(b.symbol),
  );
  return Response.json(
    rows.map(({ symbol, name, provider_symbol }) => [
      symbol,
      name,
      provider_symbol,
    ]),
    { headers: { "Cache-Control": "private, max-age=300" } },
  );
}
