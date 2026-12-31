import { json, verifiedMember, signInRequired } from "../../../../lib/account";
import { loadFeed } from "../../../../lib/quotes";
import { checkAlerts, listAlerts } from "../../../../lib/alerts";
import { quietHours } from "../../../../lib/alert-rules";
import { readSettings } from "../../../../lib/settings/store";

export async function GET(req: Request) {
  if (req.headers.get("sec-fetch-site") === "cross-site") return json({ error: "Invalid request." }, 403);
  const user = await verifiedMember();
  if (!user) return signInRequired();
  try {
    const [all, { preferences }] = await Promise.all([listAlerts(user.id), readSettings(user.id)]);
    const quiet = quietHours(preferences, Date.now());
    const waiting = all.filter(a => a.active && !a.triggered && (!a.expires || a.expires > Date.now()));
    if (!waiting.length || quiet || !preferences.inApp)
      return json({ alerts: all, checked: 0, quiet, enabled: preferences.inApp, triggered: [] });
    const symbols = [...new Set(waiting.map(a => a.symbol))];
    const { quotes } = await loadFeed(symbols, false);
    const paused = quietHours(preferences, Date.now());
    const triggered = paused ? [] : await checkAlerts(user.id, waiting, quotes);
    const alerts = triggered.length ? await listAlerts(user.id) : all;
    return json({ alerts, checked: Object.keys(quotes).length, triggered, quiet: paused, enabled: true });
  } catch {
    return json({error:"Could not check alerts."},503);
  }
}
