import { access } from "./billing";
import { supabase } from "./db";
import { matchesLevel, type Level } from "./alert-rules";
import type { Quote } from "./quotes";

export type Alert = Level & {
  id: string;
  active: boolean;
  created: number;
  triggered: boolean;
  triggeredAt: number | null;
  observedAt?: number;
  observedPrice?: number;
  legacy?: boolean;
};

export async function listAlerts(owner: string): Promise<Alert[]> {
  // Older installations stored one-shot price watches separately. Keep them
  // usable without copying member data or changing the original table.
  const results = await Promise.all(["alerts","price_alerts"].map(async table => {
    const { data, error } = await supabase.from(table).select("*").eq("owner", owner)
      .in("condition",["above","below"]).order("created", { ascending: false });
    if (error) throw error;
    return data.map((r): Alert => ({
      id: r.id, symbol: r.symbol, condition: r.condition, targetPrice: r.target_price,
      active: r.active, created: r.created, triggered: r.triggered, triggeredAt: r.triggered_at,
      kind: r.kind ?? "price", upperPrice: r.upper_price, expires: r.expires_at,
      observedAt: r.observed_at, observedPrice: r.observed_price, legacy: table === "price_alerts",
    }));
  }));
  return results.flat().sort((a,b) => (b.triggeredAt ?? b.created) - (a.triggeredAt ?? a.created));
}

export async function createAlert(owner: string, level: Level): Promise<Alert> {
  const created = Date.now(), id = crypto.randomUUID();
  const {error} = await supabase.from("alerts").insert({
    id, owner, created, kind: level.kind, symbol: level.symbol, condition: level.condition,
    target_price: level.targetPrice, upper_price: level.upperPrice, expires_at: level.expires,
  });
  if (error) throw error;
  return { ...level, id, created, triggeredAt: null, triggered: false, active: true };
}

const tableOf = (a: Alert) => a.legacy ? "price_alerts" : "alerts";
export async function changeAlert(owner: string, alert: Alert, active?: boolean) {
  const table = supabase.from(tableOf(alert));
  const { error } = await (active == null ? table.delete() : table.update({ active }))
    .eq("owner", owner).eq("id", alert.id);
  if (error) throw error;
}

export async function checkAlerts(owner: string, alerts: Alert[], quotes: Record<string, Quote>) {
  const triggered: Alert[] = [];
  for (const a of alerts) {
    const now = Date.now();
    const q = quotes[a.symbol];
    if (!a.active || a.triggered || !matchesLevel(a, q, now)) continue;
    const { error, data } = await supabase.from(tableOf(a)).update({
      triggered: true, triggered_at: now, active: false,
      ...(!a.legacy && { observed_at: q.asOf, observed_price: q.price }),
    }).eq("owner", owner).eq("id", a.id).eq("active", true).eq("triggered", false)
      .select("id").maybeSingle();
    if (error) throw error;
    if (data) triggered.push({ ...a, active: false, triggered: true, triggeredAt: now,
      observedPrice: q.price, observedAt: q.asOf });
  }
  return triggered;
}

export async function alertLimits(owner: string) {
  const { plan } = await access(owner);
  const maxByPlan: Record<string, number> = { Free: 5, Pro: 20, Elite: 50 };
  return { max: maxByPlan[plan] ?? 5 };
}
