import {
  json,
  verifiedMember,
  signInRequired,
  validPost,
  limited,
} from "../../../lib/account";
import {
  createInsight,
  listInsights,
  likeInsight,
  getInsight,
} from "../../../lib/public-feed";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (id) {
    const insight = getInsight(id);
    if (!insight) return json({ error: "Insight not found." }, 404);
    return json({ insight });
  }
  const symbol = searchParams.get("symbol") || undefined;
  const limit = Math.min(parseInt(searchParams.get("limit") || "50", 10), 100);
  const insights = listInsights(symbol, limit);
  return json({ insights, count: insights.length });
}

export async function POST(req: Request) {
  const user = await verifiedMember();
  if (!user) return signInRequired();
  if (!validPost(req)) return json({ error: "Invalid request." }, 400);
  if (limited("public-feed:" + user.id, 20))
    return json({ error: "Please wait before trying again." }, 429);

  const secret = process.env.PRYSM_VERIFICATION_SECRET;
  if (!secret)
    return json(
      { error: "Public feed is not configured on this server." },
      503,
    );

  const b = await req.json().catch(() => null);
  const { action, symbol, title, body, source, id } = b || {};

  if (action === "create") {
    if (
      typeof symbol !== "string" ||
      typeof title !== "string" ||
      !title.trim() ||
      title.length > 200 ||
      typeof body !== "string" ||
      !body.trim() ||
      body.length > 5000 ||
      typeof source !== "string" ||
      !source.trim()
    )
      return json({ error: "Invalid insight data." }, 400);
    const insight = createInsight(
      user.id,
      symbol,
      title.trim(),
      body.trim(),
      source.trim(),
      secret,
    );
    return json({ insight });
  }

  if (action === "like") {
    if (typeof id !== "string") return json({ error: "Missing insight id." }, 400);
    const ok = likeInsight(id);
    return ok ? json({ ok: true }) : json({ error: "Insight not found." }, 404);
  }

  return json({ error: "Unknown action." }, 400);
}


