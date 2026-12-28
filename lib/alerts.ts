import { randomBytes } from "node:crypto";
import { access } from "./billing";
import { sbOpt, supabase } from "./db";

export type Alert = {
  id: string;
  symbol: string;
  condition: "above" | "below";
  targetPrice: number;
  active: boolean;
  created: number;
  triggered: boolean;
  triggeredAt: number | null;
};

export async function listAlerts(owner: string): Promise<Alert[]> {
  const { data, error } = await supabase
    .from("price_alerts")
    .select("id, symbol, condition, target_price, active, created, triggered, triggered_at")
    .eq("owner", owner)
    .order("created", { ascending: false });
  if (error) throw error;
  return (data || []).map((r: any) => ({
    id: r.id,
    symbol: r.symbol,
    condition: r.condition,
    targetPrice: r.target_price,
    active: r.active,
    created: r.created,
    triggered: r.triggered,
    triggeredAt: r.triggered_at,
  }));
}

export async function createAlert(
  owner: string,
  symbol: string,
  condition: "above" | "below",
  targetPrice: number,
  now = Date.now(),
): Promise<Alert> {
  const id = randomBytes(16).toString("hex");
  const { error } = await supabase.from("price_alerts").insert({
    id,
    owner,
    symbol,
    condition,
    target_price: targetPrice,
    active: true,
    created: now,
    triggered: false,
    triggered_at: null,
  });
  if (error) throw error;
  return {
    id, symbol, condition, targetPrice, active: true, created: now,
    triggered: false, triggeredAt: null,
  };
}

export async function deleteAlert(owner: string, id: string): Promise<boolean> {
  const { error } = await supabase
    .from("price_alerts")
    .delete()
    .eq("id", id)
    .eq("owner", owner);
  if (error) throw error;
  return true;
}

export async function toggleAlert(
  owner: string,
  id: string,
  active: boolean,
): Promise<boolean> {
  const { error } = await supabase
    .from("price_alerts")
    .update({ active })
    .eq("id", id)
    .eq("owner", owner);
  if (error) throw error;
  return true;
}

export async function checkAlerts(
  owner: string,
  prices: Record<string, number>,
): Promise<Alert[]> {
  const { data: rows, error } = await supabase
    .from("price_alerts")
    .select("id, symbol, condition, target_price")
    .eq("owner", owner)
    .eq("active", true)
    .eq("triggered", false);
  if (error) throw error;

  const now = Date.now();
  const triggered: Alert[] = [];
  for (const row of rows || []) {
    const price = prices[row.symbol];
    if (price === undefined) continue;
    let fired = false;
    if (row.condition === "above" && price >= row.target_price) fired = true;
    if (row.condition === "below" && price <= row.target_price) fired = true;
    if (fired) {
      await supabase
        .from("price_alerts")
        .update({ triggered: true, triggered_at: now })
        .eq("id", row.id)
        .eq("triggered", false);
      triggered.push({
        id: row.id,
        symbol: row.symbol,
        condition: row.condition,
        targetPrice: row.target_price,
        active: true,
        created: 0,
        triggered: true,
        triggeredAt: now,
      });
    }
  }
  return triggered;
}

export async function alertLimits(owner: string) {
  const { plan } = await access(owner);
  const maxByPlan: Record<string, number> = { Free: 5, Pro: 20, Elite: 50 };
  return { max: maxByPlan[plan] ?? 5 };
}
