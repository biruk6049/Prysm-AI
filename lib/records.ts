import { createHash } from "node:crypto";
import type { Feed } from "./quotes";
import { source } from "./market";
import { sbOpt, supabase } from "./db";

export async function usage(
  owner: string,
  kind: string,
  max: number,
  increment = false,
): Promise<number> {
  const day = new Date().toISOString().slice(0, 10);

  const current = await sbOpt<{ n: number }>(
    supabase
      .from("usage")
      .select("n")
      .eq("day", day)
      .eq("owner", owner)
      .eq("kind", kind)
      .maybeSingle(),
  );
  const currentCount = current?.n ?? 0;

  if (!increment) return currentCount;

  if (currentCount >= max) return -1;

  if (currentCount === 0) {
    await supabase.from("usage").insert({ day, owner, kind, n: 1 });
  } else {
    await supabase
      .from("usage")
      .update({ n: currentCount + 1 })
      .eq("day", day)
      .eq("owner", owner)
      .eq("kind", kind);
  }
  return currentCount + 1;
}

export async function record(feed: Feed): Promise<void> {
  const now = new Date().toISOString();
  const rows = [];
  for (const [s, q] of Object.entries(feed.quotes)) {
    const candle = feed.history[s]?.at(-1);
    if (!candle) continue;
    const body = JSON.stringify({
      locked: now,
      s,
      price: q.price,
      change: q.change,
      provider: q.provider,
      time: q.time,
      status: q.status,
      candle,
      chartSource: source(s),
    });
    const id = createHash("sha256").update(body).digest("hex");
    rows.push({ id, slot: s + now.slice(0, 13), locked: now, body });
  }
  if (rows.length) {
    const { error } = await supabase.from("observations")
      .upsert(rows, { onConflict: "slot", ignoreDuplicates: true });
    if (error) throw error;
  }
}

export async function recent() {
  const { data, error, count } = await supabase
    .from("observations")
    .select("id, body, slot", { count: "exact" })
    .order("created_at", { ascending: false })
    .limit(64);
  if (error) throw error;

  const stats = await supabase
    .from("observations")
    .select("created_at, slot")
    .order("created_at", { ascending: true })
    .limit(1);

  return {
    rows: (data || []).map((r: any) => ({ id: r.id, body: r.body })),
    count: count ?? (data || []).length,
    first: stats.data?.[0]?.created_at ?? null,
    symbols: new Set((data || []).map(r => r.slot.slice(0, -13))).size,
  };
}

export async function find(hash: string) {
  const row = await sbOpt<{ id: string; body: string }>(
    supabase.from("observations").select("id, body").eq("id", hash).maybeSingle(),
  );
  return row;
}
