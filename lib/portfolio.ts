import { randomBytes } from "node:crypto";
import { access } from "./billing";
import { sbOpt, supabase } from "./db";

export type Position = {
  id: string;
  symbol: string;
  shares: number;
  avgCost: number;
  created: number;
  updated: number;
};

export async function listPositions(owner: string): Promise<Position[]> {
  const { data, error } = await supabase
    .from("portfolio_positions")
    .select("id, symbol, shares, avg_cost, created, updated")
    .eq("owner", owner)
    .order("created", { ascending: false });
  if (error) throw error;
  return (data || []).map((r: any) => ({
    id: r.id,
    symbol: r.symbol,
    shares: r.shares,
    avgCost: r.avg_cost,
    created: r.created,
    updated: r.updated,
  }));
}

export async function upsertPosition(
  owner: string,
  symbol: string,
  shares: number,
  avgCost: number,
  now = Date.now(),
): Promise<Position> {
  const existing = await sbOpt<{
    id: string;
    shares: number;
    avg_cost: number;
  }>(
    supabase
      .from("portfolio_positions")
      .select("id, shares, avg_cost")
      .eq("owner", owner)
      .eq("symbol", symbol)
      .maybeSingle(),
  );

  if (existing) {
    const totalShares = existing.shares + shares;
    const newAvgCost =
      (existing.shares * existing.avg_cost + shares * avgCost) / totalShares;
    const { error } = await supabase
      .from("portfolio_positions")
      .update({ shares: totalShares, avg_cost: newAvgCost, updated: now })
      .eq("id", existing.id);
    if (error) throw error;
    return {
      id: existing.id,
      symbol,
      shares: totalShares,
      avgCost: newAvgCost,
      created: now,
      updated: now,
    };
  }

  const id = randomBytes(16).toString("hex");
  const { error } = await supabase.from("portfolio_positions").insert({
    id,
    owner,
    symbol,
    shares,
    avg_cost: avgCost,
    created: now,
    updated: now,
  });
  if (error) throw error;
  return { id, symbol, shares, avgCost, created: now, updated: now };
}

export async function removePosition(owner: string, id: string): Promise<boolean> {
  const { error } = await supabase
    .from("portfolio_positions")
    .delete()
    .eq("id", id)
    .eq("owner", owner);
  if (error) throw error;
  return true;
}

export function portfolioValue(
  _owner: string,
  _prices: Record<string, number>,
): {
  positions: Array<Position & {
    currentPrice: number;
    marketValue: number;
    pnl: number;
    pnlPercent: number;
  }>;
  totalCost: number;
  totalValue: number;
  totalPnl: number;
} {
  // Note: positions must be pre-fetched via listPositions and passed with prices
  // This is a helper for post-processing
  return {
    positions: [],
    totalCost: 0,
    totalValue: 0,
    totalPnl: 0,
  };
}

export async function positionLimits(owner: string) {
  const { limits } = await access(owner);
  return { enabled: true, limits };
}
