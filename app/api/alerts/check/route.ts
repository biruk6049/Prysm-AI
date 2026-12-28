import {
  json,
  verifiedMember,
  signInRequired,
} from "../../../../lib/account";
import { loadFeed } from "../../../../lib/quotes";
import { checkAlerts } from "../../../../lib/alerts";

export async function GET() {
  const user = await verifiedMember();
  if (!user) return signInRequired();

  // Load this user's active untriggered alerts and check against live prices.
  // Intended to be called by a cron job (e.g. every 5 minutes).
  const { DatabaseSync } = await import("node:sqlite");
  const d = new DatabaseSync(process.env.PRYSM_DB || "prysm.sqlite");
  const rows = d
    .prepare(
      "SELECT id,symbol,condition,target_price FROM price_alerts WHERE owner=? AND active=1 AND triggered=0",
    )
    .all(user.id) as Array<{
      id: string;
      symbol: string;
      condition: string;
      target_price: number;
    }>;

  const symbols = [...new Set(rows.map((r) => r.symbol))];
  const feed = await loadFeed(symbols);
  const prices: Record<string, number> = {};
  for (const [s, q] of Object.entries(feed.quotes)) {
    prices[s] = q.price;
  }

  const triggered = checkAlerts(user.id, prices);
  return json({ checked: symbols.length, triggered });
}
