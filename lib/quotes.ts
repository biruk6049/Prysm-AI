import { hub } from "./hub";
import { lookup, readyList } from "./directory";
import { fetch, EnvHttpProxyAgent } from "undici";
import { assets, crypto, Row } from "./market";
import { nasdaqTime } from "./signal/hours";
import { forex, referenceRates } from "./forex/provider";
import { isForex, type ReferencePoint } from "./forex/pairs";
const dispatcher = new EnvHttpProxyAgent();

async function get(url: string) {
  const res = await fetch(url, {
    dispatcher,
    headers: { "User-Agent": "Mozilla/5.0 (compatible; Prysm Market Reader)" },
    signal: AbortSignal.timeout(8500),
  });
  if (!res.ok) throw Error("Provider unavailable");
  return (await res.json()) as any;
}

export type Quote = {
  s: string;
  volume?: number;
  price: number;
  change: number;
  time: string;
  provider: string;
  status: string;
  checked: number;
  asOf?: number;
  reference?: boolean;
};
export type Feed = {
  references?: Record<string, ReferencePoint[]>;
  errors?: Record<string, number>;
  quotes: Record<string, Quote>;
  history: Record<string, Row[]>;
};

async function primaryQuote(s: string): Promise<Quote> {
  const checked = Date.now(),
    id = lookup(s)!.provider_symbol;
  if (crypto(s)) {
    const base = "https://api.exchange.coinbase.com/products/" + id + "/";
    const [r, t] = await Promise.all([get(base + "ticker"), get(base + "stats")]);
    const price = +r.price;
    if (!(price > 0 && +t.open > 0 && Date.parse(r.time))) throw Error();
    return {
      s, price,
      volume: +t.volume,
      change: (price / +t.open - 1) * 100,
      time: r.time.slice(0, 19).replace("T", " ") + " UTC",
      provider: "Coinbase",
      status: checked - Date.parse(r.time) > 60000 ? "24h · delayed" : "24h",
      checked: Date.parse(r.time),
      asOf: Date.parse(r.time),
    };
  }
  const { data } = await get(
    "https://api.nasdaq.com/api/quote/" + id + "/info?assetclass=stocks",
  );
  const d = data.primaryData,
    price = Number(d.lastSalePrice.replace(/[$,]/g, "")),
    change = parseFloat(d.percentageChange);
  if (!(price > 0 && Number.isFinite(change) && d.lastTradeTimestamp)) throw Error();
  return {
    s, price,
    volume: parseFloat(String(d.volume).replace(/,/g, "")),
    change,
    time: d.lastTradeTimestamp,
    asOf: nasdaqTime(d.lastTradeTimestamp) ?? undefined,
    provider: "Nasdaq",
    status: data.isHeld ? "Halted" : /closed/i.test(data.marketStatus) ? "Market closed" : !d.isRealTime ? "Delayed" : data.marketStatus,
    checked,
  };
}

async function quote(s: string): Promise<Quote> {
  try {
    return await primaryQuote(s);
  } catch {
    const key = crypto(s) ? "Coinbase" : "Nasdaq";
    hub.errors[key]++;
    if (!crypto(s)) {
      const rows = await cached("h:" + s, 600000, () => candles(s)),
        v = rows.at(-1)!,
        prev = rows.at(-2)!;
      return {
        s, price: v[4], time: String(v[0]), volume: v[5],
        provider: "Stock Analysis", status: "Daily candle · delayed",
        asOf: Date.parse(String(v[0])),
        change: (v[4] / prev[4] - 1) * 100, checked: Date.now(),
      };
    }
    const pair = (s === "BTC" ? "XBT" : s.replace(/-USD$/, "")) + "USD";
    const result = await get("https://api.kraken.com/0/public/Ticker?pair=" + pair);
    const row: any = Object.values(result.result)[0];
    const price = Number(row.c[0]), open = Number(row.o);
    if (!(price > 0 && open > 0)) throw Error();
    return {
      s, price,
      change: (price / open - 1) * 100,
      time: new Date().toISOString().slice(0, 19).replace("T", " ") + " UTC",
      provider: "Kraken", status: "Fetched · UTC day", checked: Date.now(),
    };
  }
}

async function candles(s: string, hours = false): Promise<Row[]> {
  const rows: Row[] = crypto(s)
    ? (
        await get(
          "https://api.exchange.coinbase.com/products/" +
            lookup(s)!.provider_symbol +
            "/candles?granularity=" + (hours ? "21600" : "86400"),
        )
      ).map(([t, l, h, o, c, v]: number[]) => [
        new Date(t * 1000).toISOString().slice(0, hours ? 16 : 10) as string,
        o, h, l, c, v,
      ] as Row).reverse()
    : (
        await get(
          "https://api.stockanalysis.com/api/symbol/s/" +
            lookup(s)!.provider_symbol +
            "/history?range=1Y",
        )
      ).data.map((r: any) => [r.t, r.o, r.h, r.l, r.c, r.v] as Row).reverse();
  if (rows.length < 2 || rows.some((r) => !r.slice(1).every(Number.isFinite))) throw Error();
  return rows;
}

const cache = hub.cache;
function cached<T>(key: string, ttl: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.result;
  if (cache.size > 1200) cache.delete(cache.keys().next().value!);
  const result = fn().catch((e) => {
    cache.delete(key);
    throw e;
  });
  cache.set(key, { expires: Date.now() + ttl, result });
  return result;
}

export async function loadFeed(
  symbols = assets,
  withHistory = true,
  intra = true,
): Promise<Feed> {
  await readyList();
  const feed: Feed = { quotes: {}, history: {} };
  await Promise.allSettled(
    symbols
      .filter((s) => lookup(s)?.symbol === s)
      .flatMap<Promise<unknown>>((s) => {
        if (isForex(s)) {
          return [forex.getQuote(s).then(async q => {
            feed.quotes[s] = q;
            if (!withHistory) return;
            if (q.reference) {
              const series = await referenceRates();
              (feed.references ??= {})[s] = series[s];
            } else {
              feed.history[s] = await forex.getCandles(s, "1d", 240);
            }
          })];
        }
        const price =
          cached("q:" + s, crypto(s) ? 15000 : 30000, () => quote(s));
        return [
          price.then((v) => (feed.quotes[s] = v)),
          ...(withHistory
            ? [cached("h:" + s, 600000, () => candles(s)).then((v) => (feed.history[s] = v))]
            : []),
          ...(withHistory && intra && crypto(s) && symbols.length > 1
            ? [cached("i:" + s, 300000, () => candles(s, true)).then((v) => (feed.history[s + "6"] = v))]
            : []),
        ];
      }),
  );
  return feed;
}
