import { DatabaseSync } from "node:sqlite";
import { fetch, EnvHttpProxyAgent } from "undici";
import { assets, crypto, names } from "./market";
export type Instrument = {
  symbol: string;
  name: string;
  exchange: string;
  class: "crypto" | "stock";
  provider_symbol: string;
};
const dispatcher = new EnvHttpProxyAgent();
const initial = assets.map(
  (symbol) =>
    ({
      symbol,
      name: names[symbol],
      class: crypto(symbol) ? "crypto" : "stock",
      exchange: crypto(symbol) ? "Coinbase" : "US",
      provider_symbol: crypto(symbol) ? symbol + "-USD" : symbol,
    }) as Instrument,
);
let current = new Map(initial.map((r) => [r.symbol, r]));
let db: DatabaseSync | undefined,
  refreshAt = 0;
async function provider(url: string) {
  const r = await fetch(url, {
    dispatcher,
    signal: AbortSignal.timeout(18000),
    headers: { "User-Agent": "Mozilla/5.0 (compatible; Prysm Market Reader)" },
  });
  if (!r.ok) throw Error("Directory unavailable");
  return (await r.json()) as any;
}
async function refresh() {
  const [products, currencies, stocks] = await Promise.all([
    provider("https://api.exchange.coinbase.com/products"),
    provider("https://api.exchange.coinbase.com/currencies"),
    provider(
      "https://api.nasdaq.com/api/screener/stocks?tableonly=true&limit=10000&offset=0&download=true",
    ),
  ]);
  const list = new Map<string, Instrument>(),
    labels = new Map<string, string>(
      currencies.map((v: any) => [v.id, v.name]),
    );
  for (const v of products) {
    if (
      v.status !== "online" ||
      v.trading_disabled ||
      v.quote_currency !== "USD" ||
      !/^[A-Z0-9]{1,20}-USD$/.test(v.id)
    )
      continue;
    const symbol = crypto(v.base_currency) ? v.base_currency : v.id;
    list.set(symbol, {
      symbol,
      name: names[symbol] || labels.get(v.base_currency) || v.base_currency,
      exchange: "Coinbase",
      class: "crypto",
      provider_symbol: v.id,
    });
  }
  for (const v of stocks.data.rows) {
    const id = v.symbol.trim().replace("/", ".");
    if (!/^[A-Z0-9][A-Z0-9.-]{0,18}$/.test(id)) continue;
    const symbol = crypto(id) ? id + ".US" : id;
    list.set(symbol, {
      symbol,
      name:
        names[symbol] ||
        v.name.replace(
          / (Common Stock|Ordinary Shares|Class A Common Stock)$/i,
          "",
        ),
      exchange: "US",
      class: "stock",
      provider_symbol: id,
    });
  }
  if (list.size < 4000 || !list.has("BTC")) throw Error();
  const c = db!;
  c.exec("BEGIN IMMEDIATE");
  try {
    c.exec("UPDATE assets SET active=0");
    const add = c.prepare(
      "INSERT OR REPLACE INTO assets VALUES(?,?,?,?,?,'USD',1,NULL,?)",
    );
    const now = Date.now();
    for (const r of list.values())
      add.run(r.symbol, r.name, r.class, r.exchange, r.provider_symbol, now);
    c.exec("COMMIT");
    refreshAt = now + 86400000;
    current = list;
  } catch (err) {
    c.exec("ROLLBACK");
    throw err;
  }
}
let pending: Promise<void> | undefined;
export function directory() {
  if (!db) {
    db = new DatabaseSync(process.env.PRYSM_DB || "prysm.sqlite");
    db.exec(
      "pragma busy_timeout=5000; CREATE TABLE IF NOT EXISTS assets(symbol text primary key,name text,class text,exchange text,provider_symbol text,quote_currency text,active integer,logo_url text,updated integer)",
    );
    const rows = db
      .prepare(
        "SELECT symbol,name,class,exchange,provider_symbol,updated FROM assets WHERE active=1",
      )
      .all() as (Instrument & { updated: number })[];
    if (rows.length) {
      current = new Map(rows.map((r) => [r.symbol, r]));
      refreshAt = current.has("BRK.B") ? rows[0].updated + 86400000 : 0;
    }
    setInterval(directory, 3600000).unref();
  }
  if (Date.now() >= refreshAt && !pending) {
    refreshAt = Date.now() + 60000;
    pending = refresh()
      .catch(() => console.warn("Using last available directory"))
      .finally(() => {
        pending = undefined;
      });
  }
  return current;
}
export async function readyList() {
  const d = directory();
  if (d.size <= assets.length) await pending;
  return current;
}
export function lookup(key: string) {
  const list = directory();
  return (
    list.get(key) ||
    list.get(key + "-USD") ||
    (key.endsWith("-USD") && crypto(key.slice(0, -4))
      ? list.get(key.slice(0, -4))
      : undefined)
  );
}
