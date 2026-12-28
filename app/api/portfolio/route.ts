import {
  json,
  verifiedMember,
  signInRequired,
  validPost,
  limited,
} from "../../../lib/account";
import {
  listPositions,
  upsertPosition,
  removePosition,
  portfolioValue,
} from "../../../lib/portfolio";
import { loadFeed } from "../../../lib/quotes";

export async function GET() {
  const user = await verifiedMember();
  if (!user) return signInRequired();
  const positions = listPositions(user.id);
  const symbols = positions.map((p) => p.symbol);
  let prices: Record<string, number> = {};
  if (symbols.length) {
    const feed = await loadFeed(symbols);
    for (const [s, q] of Object.entries(feed.quotes)) {
      prices[s] = q.price;
    }
  }
  return json(portfolioValue(user.id, prices));
}

export async function POST(req: Request) {
  if (!validPost(req)) return json({ error: "Invalid request." }, 400);
  const user = await verifiedMember();
  if (!user) return signInRequired();
  if (limited("portfolio:" + user.id, 30))
    return json({ error: "Please wait before trying again." }, 429);

  const b = await req.json().catch(() => null);
  const { action, symbol, shares, avgCost } = b || {};

  if (action === "add") {
    if (
      typeof symbol !== "string" ||
      typeof shares !== "number" ||
      typeof avgCost !== "number" ||
      shares <= 0 ||
      avgCost <= 0
    )
      return json({ error: "Invalid position data." }, 400);
    const position = upsertPosition(user.id, symbol, shares, avgCost);
    return json({ position });
  }

  if (action === "remove") {
    const { id } = b || {};
    if (typeof id !== "string") return json({ error: "Missing position id." }, 400);
    const ok = removePosition(user.id, id);
    return ok ? json({ ok: true }) : json({ error: "Position not found." }, 404);
  }

  return json({ error: "Unknown action." }, 400);
}

export async function DELETE(req: Request) {
  const user = await verifiedMember();
  if (!user) return signInRequired();
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return json({ error: "Missing position id." }, 400);
  const ok = removePosition(user.id, id);
  return ok ? json({ ok: true }) : json({ error: "Position not found." }, 404);
}
