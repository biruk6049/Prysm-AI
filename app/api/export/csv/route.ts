import {
  json,
  verifiedMember,
  signInRequired,
} from "../../../../lib/account";
import { loadFeed } from "../../../../lib/quotes";
import { feedToCsv } from "../../../../lib/export";

export async function GET(req: Request) {
  const user = await verifiedMember();
  if (!user) return signInRequired();

  const { searchParams } = new URL(req.url);
  const symbolsParam = searchParams.get("symbols") || "";
  const symbols = symbolsParam.split(",").filter(Boolean);

  if (symbols.length === 0)
    return json({ error: "Provide symbols query parameter." }, 400);

  const feed = await loadFeed(symbols, true);
  const csv = feedToCsv(feed);

  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="prysm-export-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
