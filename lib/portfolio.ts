import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import { access } from "./billing";

let connection: DatabaseSync | undefined;
function db() {
  if (!connection) {
    const d = new DatabaseSync(process.env.PRYSM_DB || "prysm.sqlite");
    d.exec(`PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS portfolio_positions(
        id TEXT PRIMARY KEY,
        owner TEXT NOT NULL,
        symbol TEXT NOT NULL,
        shares REAL NOT NULL,
        avg_cost REAL NOT NULL,
        created INTEGER NOT NULL,
        updated INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS portfolio_owner ON portfolio_positions(owner);
      CREATE INDEX IF NOT EXISTS portfolio_symbol ON portfolio_positions(symbol);
    `);
    connection = d;
  }
  return connection;
}

export type Position = {
  id: string;
  symbol: string;
  shares: number;
  avgCost: number;
  created: number;
  updated: number;
};

export function listPositions(owner: string): Position[] {
  const rows = db()
    .prepare(
      "SELECT id,symbol,shares,avg_cost,created,updated FROM portfolio_positions WHERE owner=? ORDER BY created DESC",
    )
    .all(owner) as Array<{
      id: string;
      symbol: string;
      shares: number;
      avg_cost: number;
      created: number;
      updated: number;
    }>;
  return rows.map((r) => ({
    id: r.id,
    symbol: r.symbol,
    shares: r.shares,
    avgCost: r.avg_cost,
    created: r.created,
    updated: r.updated,
  }));
}

export function upsertPosition(
  owner: string,
  symbol: string,
  shares: number,
  avgCost: number,
  now = Date.now(),
): Position {
  const existing = db()
    .prepare(
      "SELECT id,shares,avg_cost FROM portfolio_positions WHERE owner=? AND symbol=?",
    )
    .get(owner, symbol) as
    | { id: string; shares: number; avg_cost: number }
    | undefined;

  if (existing) {
    const totalShares = existing.shares + shares;
    const newAvgCost =
      (existing.shares * existing.avg_cost + shares * avgCost) / totalShares;
    db()
      .prepare(
        "UPDATE portfolio_positions SET shares=?,avg_cost=?,updated=? WHERE id=?",
      )
      .run(totalShares, newAvgCost, now, existing.id);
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
  db()
    .prepare(
      "INSERT INTO portfolio_positions(id,owner,symbol,shares,avg_cost,created,updated) VALUES(?,?,?,?,?,?,?)",
    )
    .run(id, owner, symbol, shares, avgCost, now, now);
  return { id, symbol, shares, avgCost, created: now, updated: now };
}

export function removePosition(owner: string, id: string): boolean {
  const result = db()
    .prepare("DELETE FROM portfolio_positions WHERE id=? AND owner=?")
    .run(id, owner);
  return (result.changes ?? 0) > 0;
}

export function portfolioValue(
  owner: string,
  prices: Record<string, number>,
): {
  positions: Array<Position & { currentPrice: number; marketValue: number; pnl: number; pnlPercent: number }>;
  totalCost: number;
  totalValue: number;
  totalPnl: number;
} {
  const positions = listPositions(owner);
  let totalCost = 0;
  let totalValue = 0;
  let totalPnl = 0;
  const enriched = positions.map((p) => {
    const currentPrice = prices[p.symbol] ?? 0;
    const marketValue = p.shares * currentPrice;
    const cost = p.shares * p.avgCost;
    const pnl = marketValue - cost;
    const pnlPercent = cost ? (pnl / cost) * 100 : 0;
    totalCost += cost;
    totalValue += marketValue;
    totalPnl += pnl;
    return { ...p, currentPrice, marketValue, pnl, pnlPercent };
  });
  return { positions: enriched, totalCost, totalValue, totalPnl };
}

export function positionLimits(owner: string) {
  const { limits } = access(owner);
  // Portfolio positions are informational; no daily limit, but gate behind Pro+
  return { enabled: true };
}
