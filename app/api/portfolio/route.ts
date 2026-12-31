import {
  json,
  verifiedMember,
  signInRequired,
  validPost,
} from "../../../lib/account";
import {
  listPositions,
  upsertPosition,
  removePosition,
} from "../../../lib/portfolio";
import { loadFeed } from "../../../lib/quotes";

export async function GET() {
  const user = await verifiedMember();
  if (!user) return signInRequired();
  const positions = await listPositions(user.id);
  const symbols = positions.map((p) => p.symbol);
  const prices: Record<string, number> = {};
  if (symbols.length) {
    const feed = await loadFeed(symbols);
    for (const [s, q] of Object.entries(feed.quotes)) {
      prices[s] = q.price;
    }
  }
  // Compute portfolio value client-side from positions + prices
  return json({ positions, prices });
}

export async function POST(req: Request) {
  if (!validPost(req)) return json({ error: "Invalid request." }, 400);
  const user = await verifiedMember();
  if (!user) return signInRequired();

  const b = await req.json().catch(() => null);
  const { action, symbol, shares, avgCost, id } = b || {};

  if (action === "add") {
    if (
      typeof symbol !== "string" ||
      typeof shares !== "number" ||
      typeof avgCost !== "number" ||
      shares <= 0 ||
      avgCost <= 0
    )
      return json({ error: "Invalid position data." }, 400);
    const position = await upsertPosition(user.id, symbol, shares, avgCost);
    return json({ position });
  }

  if (action === "remove") {
    if (typeof id !== "string")
      return json({ error: "Missing position id." }, 400);
    await removePosition(user.id, id);
    return json({ ok: true });
  }

  return json({ error: "Unknown action." }, 400);
}

export async function DELETE(req: Request) {
  const user = await verifiedMember();
  if (!user) return signInRequired();
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return json({ error: "Missing position id." }, 400);
  await removePosition(user.id, id);
  return json({ ok: true });
}
