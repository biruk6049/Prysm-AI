import {
  json,
  verifiedMember,
  signInRequired,
} from "../../../lib/account";
import { loadFeed } from "../../../lib/quotes";
import { allIndicators } from "../../../lib/indicators";
import { assets } from "../../../lib/market";

export async function GET(req: Request) {
  const user = await verifiedMember();
  if (!user) return signInRequired();

  const { searchParams } = new URL(req.url);
  const symbol = searchParams.get("symbol");
  const period = searchParams.get("period") || "1M";

  if (!symbol || !assets.includes(symbol))
    return json({ error: "Invalid symbol." }, 400);

  const feed = await loadFeed([symbol], true);
  const history = feed.history[symbol];
  if (!history || history.length < 2)
    return json({ error: "Insufficient history for indicators." }, 400);

  const indicators = allIndicators(history);
  const quote = feed.quotes[symbol];
  return json({
    symbol,
    period,
    price: quote?.price ?? null,
    indicators,
  });
}
