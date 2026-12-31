import {
  json,
  verifiedMember,
  signInRequired,
} from "../../../../lib/account";
import { loadFeed } from "../../../../lib/quotes";
import { checkAlerts, listAlerts } from "../../../../lib/alerts";
import { isForex } from "../../../../lib/forex/pairs";
import { readSettings } from "../../../../lib/settings/store";

function inQuietHours(p: { quietHours?: boolean; quietStart?: string; quietEnd?: string }, now: number) {
  if (!p.quietHours || !p.quietStart || !p.quietEnd) return false;
  const [sh, sm] = p.quietStart.split(":").map(Number);
  const [eh, em] = p.quietEnd.split(":").map(Number);
  const start = sh * 60 + sm;
  const end = eh * 60 + em;
  const d = new Date(now);
  const minutes = d.getUTCHours() * 60 + d.getUTCMinutes();
  if (start <= end) return minutes >= start && minutes < end;
  return minutes >= start || minutes < end;
}

export async function GET() {
  const user = await verifiedMember();
  if (!user) return signInRequired();

  const prefs = await readSettings(user.id).catch(() => null);
  const now = Date.now();
  const quiet = inQuietHours(prefs?.preferences || {}, now);

  const alerts = (await listAlerts(user.id)).filter(
    (a) => a.active && !a.triggered,
  );
  if (!alerts.length) return json({ checked: 0, triggered: [], quiet });

  const symbols = [...new Set(alerts.map((a) => a.symbol))];
  const feed = await loadFeed(symbols);
  const prices: Record<string, number> = {};
  for (const [s, q] of Object.entries(feed.quotes)) {
    if (isForex(s) && (q.reference || !q.asOf || q.status !== "Session" || Date.now() - q.asOf > 120000)) continue;
    prices[s] = q.price;
  }

  const triggered = quiet ? [] : await checkAlerts(user.id, prices);
  return json({ checked: symbols.length, triggered, quiet });
}
