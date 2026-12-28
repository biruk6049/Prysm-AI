import { DatabaseSync } from "node:sqlite";
import { randomBytes, createHash } from "node:crypto";

let connection: DatabaseSync | undefined;
function db() {
  if (!connection) {
    const d = new DatabaseSync(process.env.PRYSM_DB || "prysm.sqlite");
    d.exec(`PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS public_insights(
        id TEXT PRIMARY KEY,
        owner_hash TEXT NOT NULL,
        symbol TEXT NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        source TEXT NOT NULL,
        hash TEXT NOT NULL,
        created INTEGER NOT NULL,
        likes INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS insights_symbol ON public_insights(symbol);
      CREATE INDEX IF NOT EXISTS insights_created ON public_insights(created DESC);
    `);
    connection = d;
  }
  return connection;
}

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

/**
 * Hash an owner id to an anonymous identifier so insights are not linkable
 * to a specific account on the public feed.
 */
export function anonymizeOwner(owner: string, secret: string): string {
  return createHash("sha256").update(`${owner}|${secret}`).digest("hex").slice(0, 16);
}

export function createInsight(
  owner: string,
  symbol: string,
  title: string,
  body: string,
  source: string,
  secret: string,
  now = Date.now(),
): PublicInsight {
  const id = randomBytes(16).toString("hex");
  const ownerHash = anonymizeOwner(owner, secret);
  const payload = `${symbol}|${title}|${body}|${source}|${now}`;
  const hash = createHash("sha256").update(payload).digest("hex");
  db()
    .prepare(
      "INSERT INTO public_insights(id,owner_hash,symbol,title,body,source,hash,created,likes) VALUES(?,?,?,?,?,?,?,?,0)",
    )
    .run(id, ownerHash, symbol, title, body, source, hash, now);
  return { id, symbol, title, body, source, hash, created: now, likes: 0 };
}

export function listInsights(symbol?: string, limit = 50): PublicInsight[] {
  const rows = symbol
    ? db()
        .prepare(
          "SELECT id,symbol,title,body,source,hash,created,likes FROM public_insights WHERE symbol=? ORDER BY created DESC LIMIT ?",
        )
        .all(symbol, limit)
    : db()
        .prepare(
          "SELECT id,symbol,title,body,source,hash,created,likes FROM public_insights ORDER BY created DESC LIMIT ?",
        )
    .all(limit) as Array<{
      id: unknown;
      symbol: unknown;
      title: unknown;
      body: unknown;
      source: unknown;
      hash: unknown;
      created: unknown;
      likes: unknown;
    }>;
  return rows.map((r) => ({
    id: String(r.id),
    symbol: String(r.symbol),
    title: String(r.title),
    body: String(r.body),
    source: String(r.source),
    hash: String(r.hash),
    created: Number(r.created),
    likes: Number(r.likes),
  }));
}

export function likeInsight(id: string): boolean {
  const result = db()
    .prepare("UPDATE public_insights SET likes = likes + 1 WHERE id=?")
    .run(id);
  return (result.changes ?? 0) > 0;
}

export function getInsight(id: string): PublicInsight | undefined {
  const row = db()
    .prepare(
      "SELECT id,symbol,title,body,source,hash,created,likes FROM public_insights WHERE id=?",
    )
    .get(id) as
    | { id: string; symbol: string; title: string; body: string; source: string; hash: string; created: number; likes: number }
    | undefined;
  if (!row) return undefined;
  return {
    id: row.id,
    symbol: row.symbol,
    title: row.title,
    body: row.body,
    source: row.source,
    hash: row.hash,
    created: row.created,
    likes: row.likes,
  };
}
