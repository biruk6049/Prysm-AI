import {
  json,
  verifiedMember,
  signInRequired,
  validPost,
} from "../../../lib/account";
import {
  listAlerts,
  createAlert,
  deleteAlert,
  toggleAlert,
  alertLimits,
} from "../../../lib/alerts";

export async function GET() {
  const user = await verifiedMember();
  if (!user) return signInRequired();
  const alerts = await listAlerts(user.id);
  const { max } = await alertLimits(user.id);
  return json({ alerts, max, count: alerts.length });
}

export async function POST(req: Request) {
  if (!validPost(req)) return json({ error: "Invalid request." }, 400);
  const user = await verifiedMember();
  if (!user) return signInRequired();

  const b = await req.json().catch(() => null);
  const { action, symbol, condition, targetPrice, id, active } = b || {};

  if (action === "create") {
    const { max } = await alertLimits(user.id);
    const existing = await listAlerts(user.id);
    if (existing.length >= max)
      return json(
        { error: `Alert limit reached (${max}). Delete an alert first.` },
        403,
      );
    if (
      typeof symbol !== "string" ||
      (condition !== "above" && condition !== "below") ||
      typeof targetPrice !== "number" ||
      targetPrice <= 0
    )
      return json({ error: "Invalid alert data." }, 400);
    const alert = await createAlert(user.id, symbol, condition, targetPrice);
    return json({ alert });
  }

  if (action === "toggle") {
    if (typeof id !== "string" || typeof active !== "boolean")
      return json({ error: "Invalid toggle data." }, 400);
    await toggleAlert(user.id, id, active);
    return json({ ok: true });
  }

  if (action === "delete") {
    if (typeof id !== "string") return json({ error: "Missing alert id." }, 400);
    await deleteAlert(user.id, id);
    return json({ ok: true });
  }

  return json({ error: "Unknown action." }, 400);
}
