import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import { access } from "./billing";

let connection: DatabaseSync | undefined;
function db() {
  if (!connection) {
    const d = new DatabaseSync(process.env.PRYSM_DB || "prysm.sqlite");
    d.exec(`PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS price_alerts(
        id TEXT PRIMARY KEY,
        owner TEXT NOT NULL,
        symbol TEXT NOT NULL,
        condition TEXT NOT NULL CHECK(condition IN ('above','below')),
        target_price REAL NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        created INTEGER NOT NULL,
        triggered INTEGER NOT NULL DEFAULT 0,
        triggered_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS alerts_owner ON price_alerts(owner);
      CREATE INDEX IF NOT EXISTS alerts_active ON price_alerts(active, triggered);
    `);
    connection = d;
  }
  return connection;
}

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

export function listAlerts(owner: string): Alert[] {
  const rows = db()
    .prepare(
      "SELECT id,symbol,condition,target_price,active,created,triggered,triggered_at FROM price_alerts WHERE owner=? ORDER BY created DESC",
    )
    .all(owner) as Array<{
      id: string;
      symbol: string;
      condition: string;
      target_price: number;
      active: number;
      created: number;
      triggered: number;
      triggered_at: number | null;
    }>;
  return rows.map((r) => ({
    id: r.id,
    symbol: r.symbol,
    condition: r.condition as "above" | "below",
    targetPrice: r.target_price,
    active: r.active === 1,
    created: r.created,
    triggered: r.triggered === 1,
    triggeredAt: r.triggered_at,
  }));
}

export function createAlert(
  owner: string,
  symbol: string,
  condition: "above" | "below",
  targetPrice: number,
  now = Date.now(),
): Alert {
  const id = randomBytes(16).toString("hex");
  db()
    .prepare(
      "INSERT INTO price_alerts(id,owner,symbol,condition,target_price,active,created,triggered,triggered_at) VALUES(?,?,?,?,?,1,?,0,NULL)",
    )
    .run(id, owner, symbol, condition, targetPrice, now);
  return {
    id,
    symbol,
    condition,
    targetPrice,
    active: true,
    created: now,
    triggered: false,
    triggeredAt: null,
  };
}

export function deleteAlert(owner: string, id: string): boolean {
  const result = db()
    .prepare("DELETE FROM price_alerts WHERE id=? AND owner=?")
    .run(id, owner);
  return (result.changes ?? 0) > 0;
}

export function toggleAlert(owner: string, id: string, active: boolean): boolean {
  const result = db()
    .prepare("UPDATE price_alerts SET active=? WHERE id=? AND owner=?")
    .run(active ? 1 : 0, id, owner);
  return (result.changes ?? 0) > 0;
}

/**
 * Check active untriggered alerts for an owner against current prices.
 * Returns alerts that were just triggered and marks them in the database.
 */
export function checkAlerts(
  owner: string,
  prices: Record<string, number>,
): Alert[] {
  const rows = db()
    .prepare(
      "SELECT id,owner,symbol,condition,target_price FROM price_alerts WHERE owner=? AND active=1 AND triggered=0",
    )
    .all(owner) as Array<{
      id: string;
      owner: string;
      symbol: string;
      condition: string;
      target_price: number;
    }>;

  const now = Date.now();
  const triggered: Alert[] = [];
  for (const row of rows) {
    const price = prices[row.symbol];
    if (price === undefined) continue;
    let fired = false;
    if (row.condition === "above" && price >= row.target_price) fired = true;
    if (row.condition === "below" && price <= row.target_price) fired = true;
    if (fired) {
      db()
        .prepare(
          "UPDATE price_alerts SET triggered=1,triggered_at=? WHERE id=? AND triggered=0",
        )
        .run(now, row.id);
      triggered.push({
        id: row.id,
        symbol: row.symbol,
        condition: row.condition as "above" | "below",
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

export function alertLimits(owner: string) {
  const { plan, limits } = access(owner);
  // Free: 5 alerts, Pro: 20, Elite: 50
  const maxByPlan: Record<string, number> = { Free: 5, Pro: 20, Elite: 50 };
  return { max: maxByPlan[plan] ?? 5 };
}
