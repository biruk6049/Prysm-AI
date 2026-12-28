import {
  json,
  verifiedMember,
  signInRequired,
} from "../../../../lib/account";
import { loadFeed } from "../../../../lib/quotes";
import { checkAlerts, listAlerts } from "../../../../lib/alerts";

export async function GET() {
  const user = await verifiedMember();
  if (!user) return signInRequired();

  const alerts = (await listAlerts(user.id)).filter(
    (a) => a.active && !a.triggered,
  );
  if (!alerts.length) return json({ checked: 0, triggered: [] });

  const symbols = [...new Set(alerts.map((a) => a.symbol))];
  const feed = await loadFeed(symbols);
  const prices: Record<string, number> = {};
  for (const [s, q] of Object.entries(feed.quotes)) {
    prices[s] = q.price;
  }

  const triggered = await checkAlerts(user.id, prices);
  return json({ checked: symbols.length, triggered });
}
