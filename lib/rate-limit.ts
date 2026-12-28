import { DatabaseSync } from "node:sqlite";

let connection: DatabaseSync | undefined;
function db() {
  if (!connection) {
    const d = new DatabaseSync(process.env.PRYSM_DB || "prysm.sqlite");
    d.exec(
      `PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS rate_limits(
        key TEXT PRIMARY KEY,
        count INTEGER NOT NULL DEFAULT 0,
        window_start INTEGER NOT NULL
      );`,
    );
    connection = d;
  }
  return connection;
}

/**
 * Persistent, SQLite-backed rate limiter.
 * Survives server restarts and works across multiple Node workers
 * when backed by a shared SQLite file (WAL mode recommended for concurrency).
 *
 * @param key   Unique identifier (e.g. "auth:1.2.3.4" or "payments:user-123")
 * @param max   Maximum requests allowed within the span
 * @param span  Time window in milliseconds
 * @returns true if the request is rate-limited (should be rejected)
 */
export function limited(key: string, max = 10, span = 60000): boolean {
  const now = Date.now();
  const d = db();

  // Clean expired windows for this key
  const row = d
    .prepare("SELECT count, window_start FROM rate_limits WHERE key=?")
    .get(key) as { count: number; window_start: number } | undefined;

  if (!row || now - row.window_start >= span) {
    // Start a new window
    d.prepare(
      "INSERT OR REPLACE INTO rate_limits(key, count, window_start) VALUES(?, 1, ?)",
    ).run(key, now);
    return false;
  }

  if (row.count >= max) {
    return true;
  }

  d.prepare("UPDATE rate_limits SET count = count + 1 WHERE key=?").run(key);
  return false;
}

/** Reset the counter for a key (used in tests or after successful actions). */
export function reset(key: string): void {
  db().prepare("DELETE FROM rate_limits WHERE key=?").run(key);
}

/** Get current count for a key (informational). */
export function count(key: string): number {
  const row = db()
    .prepare("SELECT count FROM rate_limits WHERE key=?")
    .get(key) as { count: number } | undefined;
  return row?.count ?? 0;
}
