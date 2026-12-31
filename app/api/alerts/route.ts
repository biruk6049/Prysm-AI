import {
  json,
  verifiedMember,
  signInRequired,
  validPost,
} from "../../../lib/account";
import {
  listAlerts,
  createAlert,
  changeAlert,
  alertLimits,
} from "../../../lib/alerts";
import { isForex } from "../../../lib/forex/pairs";
import { readyList } from "../../../lib/directory";
import { signalLevel, type Level } from "../../../lib/alert-rules";
import { signals } from "../../../lib/signal/log";
import { guard } from "../../../lib/signal/guard";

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
  const { action, symbol, condition, targetPrice, id, active, kind = "price", hash } = b || {};

  if (action === "create") {
    const { max } = await alertLimits(user.id);
    const existing = await listAlerts(user.id);
    if (existing.length >= max)
      return json(
        { error: `Alert limit reached (${max}). Delete an alert first.` },
        403,
      );
    let level: Level | null;
    if (kind === "entry" || kind === "stop" || kind === "profit") {
      if (typeof hash !== "string" || !/^[a-f0-9]{64}$/.test(hash)) return json({error:"Missing signal."},400);
      const [row] = await signals(user.id, hash);
      if (!row) return json({error:"Signal unavailable."},404);
      level = signalLevel(guard(row.signal,Date.now(),row.reason).signal,kind);
      if (!level || (level.expires && level.expires <= Date.now() + 1000))
        return json({error:"Refresh the analysis before creating this alert."},409);
    } else {
      if (typeof symbol !== "string" || !(await readyList()).has(symbol) ||
        (condition !== "above" && condition !== "below") ||
        !Number.isFinite(targetPrice) || targetPrice <= 0 ||
        (kind !== "price" && kind !== "reference") || (kind === "reference" && !isForex(symbol)))
        return json({ error: "Invalid alert data." }, 400);
      level = { symbol, condition, kind, targetPrice };
    }
    const alert = await createAlert(user.id, level);
    return json({ alert });
  }

  if (action === "toggle" || action === "delete") {
    if (typeof id !== "string" || (action === "toggle" && typeof active !== "boolean"))
      return json({ error: "Invalid alert." }, 400);
    const alert = (await listAlerts(user.id)).find(a => a.id === id);
    if (!alert) return json({error:"Alert unavailable."},404);
    await changeAlert(user.id, alert, action === "delete" ? undefined : active);
    return json({ ok: true });
  }

  return json({ error: "Unknown action." }, 400);
}
