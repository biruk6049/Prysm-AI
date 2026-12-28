import { sbOpt, supabase } from "./db";

/**
 * Persistent, Supabase-backed rate limiter.
 * Works across Vercel serverless invocations.
 */
export async function limited(
  key: string,
  max = 10,
  span = 60000,
): Promise<boolean> {
  const now = Date.now();
  const row = await sbOpt<{ count: number; window_start: number }>(
    supabase.from("rate_limits").select("count, window_start").eq("key", key).maybeSingle(),
  );

  if (!row || now - row.window_start >= span) {
    const { error } = await supabase.from("rate_limits").upsert({
      key, count: 1, window_start: now,
    }, { onConflict: "key" });
    if (error) throw error;
    return false;
  }

  if (row.count >= max) return true;

  const { error } = await supabase
    .from("rate_limits")
    .update({ count: row.count + 1 })
    .eq("key", key);
  if (error) throw error;
  return false;
}

export async function reset(key: string): Promise<void> {
  await supabase.from("rate_limits").delete().eq("key", key);
}

export async function count(key: string): Promise<number> {
  const row = await sbOpt<{ count: number }>(
    supabase.from("rate_limits").select("count").eq("key", key).maybeSingle(),
  );
  return row?.count ?? 0;
}
