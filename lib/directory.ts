import { fetch, EnvHttpProxyAgent } from "undici";
import { hasAdminDb, supabase } from "./db";
import { pairs, pairName } from "./forex/pairs";

export type Instrument = {
  symbol: string;
  name: string;
  exchange: string;
  class: "crypto" | "stock" | "forex";
  provider_symbol: string;
};

const dispatcher = new EnvHttpProxyAgent();
const initialAssets: string[] = [
  "BTC", "ETH", "SOL", "XRP", "LTC", "DOGE", "ADA",
  "NVDA", "AAPL", "AMD", "AMZN", "MSFT", "GOOGL", "META", "NFLX", "TSLA",
];
const names: Record<string, string> = {
  BTC: "Bitcoin", ETH: "Ethereum", SOL: "Solana", XRP: "XRP", LTC: "Litecoin",
  DOGE: "Dogecoin", ADA: "Cardano", NVDA: "NVIDIA", AAPL: "Apple", AMD: "AMD",
  AMZN: "Amazon", MSFT: "Microsoft", GOOGL: "Alphabet", META: "Meta", NFLX: "Netflix", TSLA: "Tesla",
};
export const crypto = (s: string) =>
  ["BTC", "ETH", "SOL", "XRP", "LTC", "DOGE", "ADA"].includes(s) ||
  s.endsWith("-USD");
export const assets = initialAssets;
export const namesMap = names;

const initial: Instrument[] = initialAssets.map((symbol) => ({
  symbol,
  name: names[symbol] || symbol,
  class: crypto(symbol) ? "crypto" : "stock",
  exchange: crypto(symbol) ? "Coinbase" : "US",
  provider_symbol: crypto(symbol) ? symbol + "-USD" : symbol,
}));

const fx: Instrument[] = pairs.map(symbol => ({
  symbol, name: pairName(symbol), class: "forex", exchange: "FX", provider_symbol: symbol,
}));
let current = new Map([...initial, ...fx].map((r) => [r.symbol, r]));
let loaded = false;

async function loadFromSupabase() {
  const { data, error } = await supabase
    .from("assets")
    .select("symbol, name, class, exchange, provider_symbol")
    .eq("active", true);
  if (error || !data?.length) return;
  const list = new Map(current);
  for (const r of data) {
    list.set(r.symbol, {
      symbol: r.symbol,
      name: r.name,
      class: r.class as "crypto" | "stock",
      exchange: r.exchange,
      provider_symbol: r.provider_symbol,
    });
  }
  for (const item of fx) list.set(item.symbol, item);
  current = list;
  loaded = true;
}

async function ensureLoaded() {
  if (loaded) return;
  if (hasAdminDb) await loadFromSupabase();
  if (!loaded) {
    // Fallback to initial assets if Supabase is empty
    loaded = true;
  }
}

export function directory(): Map<string, Instrument> {
  return current;
}

export async function readyList() {
  await ensureLoaded();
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

export async function refresh() {
  const [products, currencies, stocks] = await Promise.all([
    fetch("https://api.exchange.coinbase.com/products", {
      dispatcher,
      signal: AbortSignal.timeout(18000),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; Prysm Market Reader)" },
    }),
    fetch("https://api.exchange.coinbase.com/currencies", {
      dispatcher,
      signal: AbortSignal.timeout(18000),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; Prysm Market Reader)" },
    }),
    fetch(
      "https://api.nasdaq.com/api/screener/stocks?tableonly=true&limit=10000&offset=0&download=true",
      {
        dispatcher,
        signal: AbortSignal.timeout(18000),
        headers: { "User-Agent": "Mozilla/5.0 (compatible; Prysm Market Reader)" },
      },
    ),
  ]);
  if (!products.ok || !currencies.ok || !stocks.ok) throw Error("Directory unavailable");
  const [productsJson, currenciesJson, stocksJson] = await Promise.all([
    products.json() as Promise<any[]>,
    currencies.json() as Promise<any[]>,
    stocks.json() as Promise<{ data: { rows: any[] } }>,
  ]);

  const list = new Map<string, Instrument>();
  const labels = new Map<string, string>(
    currenciesJson.map((v: any) => [v.id, v.name]),
  );

  for (const v of productsJson) {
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
  for (const v of stocksJson.data.rows) {
    const id = v.symbol.trim().replace("/", ".");
    if (!/^[A-Z0-9][A-Z0-9.-]{0,18}$/.test(id)) continue;
    const symbol = crypto(id) ? id + ".US" : id;
    list.set(symbol, {
      symbol,
      name:
        names[symbol] ||
        v.name.replace(/ (Common Stock|Ordinary Shares|Class A Common Stock)$/i, ""),
      exchange: "US",
      class: "stock",
      provider_symbol: id,
    });
  }
  if (list.size < 4000 || !list.has("BTC")) throw Error();

  const rows = Array.from(list.values()).map((r) => ({
    symbol: r.symbol,
    name: r.name,
    class: r.class,
    exchange: r.exchange,
    provider_symbol: r.provider_symbol,
    quote_currency: "USD",
    active: true,
    updated: Date.now(),
  }));
  const { error } = await supabase.from("assets").upsert(rows);
  if (error) throw error;

  for (const item of fx) list.set(item.symbol, item);
  current = list;
  loaded = true;
}
