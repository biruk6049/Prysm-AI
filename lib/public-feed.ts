import { randomBytes, createHash } from "node:crypto";
import { sbOpt, supabase } from "./db";

export type PublicInsight = {
  id: string;
  symbol: string;
  title: string;
  body: string;
  source: string;
  hash: string;
  created: number;
  likes: number;
};

export function anonymizeOwner(owner: string, secret: string): string {
  return createHash("sha256").update(`${owner}|${secret}`).digest("hex").slice(0, 16);
}

export async function createInsight(
  owner: string,
  symbol: string,
  title: string,
  body: string,
  source: string,
  secret: string,
  now = Date.now(),
): Promise<PublicInsight> {
  const id = randomBytes(16).toString("hex");
  const ownerHash = anonymizeOwner(owner, secret);
  const payload = `${symbol}|${title}|${body}|${source}|${now}`;
  const hash = createHash("sha256").update(payload).digest("hex");
  const { error } = await supabase.from("public_insights").insert({
    id, owner_hash: ownerHash, symbol, title, body, source, hash, created: now, likes: 0,
  });
  if (error) throw error;
  return { id, symbol, title, body, source, hash, created: now, likes: 0 };
}

export async function listInsights(symbol?: string, limit = 50): Promise<PublicInsight[]> {
  let query = supabase
    .from("public_insights")
    .select("id, symbol, title, body, source, hash, created, likes")
    .order("created", { ascending: false })
    .limit(limit);
  if (symbol) query = query.eq("symbol", symbol);
  const { data, error } = await query;
  if (error) throw error;
  return (data || []).map((r: any) => ({
    id: r.id, symbol: r.symbol, title: r.title, body: r.body,
    source: r.source, hash: r.hash, created: r.created, likes: r.likes,
  }));
}

export async function likeInsight(id: string): Promise<boolean> {
  const { error } = await supabase
    .from("public_insights")
    .update({ likes: supabase.from("public_insights").select("likes").eq("id", id).single() })
    .eq("id", id);
  // Simpler approach: increment via RPC or just update
  const { error: e2 } = await supabase.rpc("increment_likes", { p_id: id });
  if (e2) throw e2;
  return true;
}

export async function getInsight(id: string): Promise<PublicInsight | undefined> {
  const row = await sbOpt<{
    id: string; symbol: string; title: string; body: string;
    source: string; hash: string; created: number; likes: number;
  }>(
    supabase.from("public_insights").select("*").eq("id", id).maybeSingle(),
  );
  if (!row) return undefined;
  return {
    id: row.id, symbol: row.symbol, title: row.title, body: row.body,
    source: row.source, hash: row.hash, created: row.created, likes: row.likes,
  };
}
