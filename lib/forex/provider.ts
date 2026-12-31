import { Redis } from "@upstash/redis";
import { z } from "../validation";
import type { MarketDataProvider, Timeframe, Candle } from "../market-data";
import type { Quote } from "../quotes";
import { marketOpen } from "../signal/hours";
import { isForex, pairName, pairs, type Pair, type ReferencePoint } from "./pairs";
import { dailyRates, dayMs, isoDay } from "./daily";
import history from "./history.json";

const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const redis = url && token ? new Redis({ url, token, retry: false }) : undefined;
const cache = new Map<string, { until: number; result: Promise<unknown> }>();

export function cached<T>(key: string, seconds: number, load: () => Promise<T>): Promise<T> {
  const k = `fx:v2:${key}`;
  const existing = cache.get(k);
  if (existing && existing.until > Date.now()) return existing.result as Promise<T>;
  const result = (async () => {
    const hit = await redis?.get<T>(k).catch(() => null);
    if (hit != null) return hit;
    const data = await load();
    await redis?.set(k, data, { ex: seconds }).catch(() => undefined);
    return data;
  })();
  cache.set(k, { until: Infinity, result });
  result.then(() => cache.set(k, { until: Date.now() + seconds * 1000, result }), () => cache.delete(k));
  return result;
}

async function request(url: URL, key?: string): Promise<unknown> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, {
        headers: key ? { Authorization: `apikey ${key}` } : undefined,
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
      });
      if (response.ok) return await response.json();
      if (response.status < 500 && response.status !== 429) break;
    } catch { /* Retry a transient transport failure. */ }
    if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 250 * 2 ** attempt));
  }
  throw Error("FX provider unavailable");
}

const rates = z.array(z.object({
  date: z.iso.date(), base: z.literal("USD"), quote: z.string(), rate: z.number().positive(),
}));
export function crossRates(raw: unknown) {
  const daily = new Map<string, Map<string, number>>();
  for (const { date, quote, rate } of rates.parse(raw)) {
    const day = daily.get(date) || new Map([["USD", 1]]);
    day.set(quote, rate);
    daily.set(date, day);
  }
  const rows = [...daily.entries()].sort(([a], [b]) => a.localeCompare(b));
  const result = {} as Record<Pair, ReferencePoint[]>;
  for (const pair of pairs) {
    const [base, counter] = pair.split("/");
    result[pair] = rows.flatMap(([date, day]) => {
      const a = day.get(base), b = day.get(counter);
      return a && b ? [{ date, rate: b / a }] : [];
    });
  }
  return result;
}

export function referenceRates() {
  return cached("daily", 3600, async () => {
    const latest = await dailyRates("latest");
    const end = Date.parse(latest.date);
    if (Date.now() - end > 4 * dayMs) throw Error("Outdated FX source");
    const saved = new Map<string, typeof latest>(history.map(r => [r.date, r]));
    saved.set(latest.date, latest);
    const days = Array.from({ length: 180 }, (_, i) => isoDay(end - i * dayMs));
    const missing = days.filter(date => !saved.has(date));
    // Bounded parallelism and a total deadline even on a cold deployment.
    const deadline = AbortSignal.timeout(6500);
    await Promise.all(Array.from({ length: Math.min(5, missing.length) }, async () => {
      while (missing.length && !deadline.aborted) {
        const date = missing.shift()!;
        try { saved.set(date, await dailyRates(date, deadline)); }
        catch { /* Leave a gap instead of interpolating a price. */ }
      }
    }));
    return crossRates(days.flatMap(date =>
      Object.entries(saved.get(date)?.values ?? {}).map(([quote, rate]) =>
        ({ date, base: "USD", quote, rate }))));
  });
}

function assertPair(s: string): asserts s is Pair {
  if (!isForex(s)) throw Error("Unsupported FX pair");
}

const liveQuote = z.object({
  timestamp: z.number().int().positive(), close: z.coerce.number().positive(),
  percent_change: z.coerce.number(), is_market_open: z.boolean().optional(),
});
const bar = z.object({
  datetime: z.string(), open: z.coerce.number().positive(), high: z.coerce.number().positive(),
  low: z.coerce.number().positive(), close: z.coerce.number().positive(),
});

export class ForexProvider implements MarketDataProvider {
  id = "forex";
  markets: ["forex"] = ["forex"];

  private key(symbol: Pair) {
    // Credentials alone do not establish display, redistribution or AI rights.
    if (process.env.PRYSM_FX_LICENSED !== "true") return;
    if (symbol.startsWith("X") && process.env.PRYSM_METALS_LICENSED !== "true") return;
    return process.env.TWELVE_DATA_API_KEY?.trim();
  }

  async search(q: string) {
    const term = q.toLowerCase().replace(/[\s/-]/g, "");
    return pairs.filter(s => (s + pairName(s)).toLowerCase().replace(/[\s/-]/g, "").includes(term))
      .map(symbol => ({ symbol, name: pairName(symbol), market: "forex" as const }));
  }

  async getQuote(symbol: string): Promise<Quote> {
    assertPair(symbol);
    const key = this.key(symbol);
    const price = await cached<Quote>(`quote:${key ? "licensed" : "reference"}:${symbol}`, 10, async () => {
      if (key) {
        try {
          const endpoint = new URL("https://api.twelvedata.com/quote");
          endpoint.searchParams.set("symbol", symbol);
          const q = liveQuote.parse(await request(endpoint, key));
          const asOf = q.timestamp * 1000;
          return { s: symbol, provider: "Twelve Data", price: q.close, change: q.percent_change,
            checked: Date.now(), asOf, time: new Date(asOf).toISOString(),
            status: q.is_market_open === false ? "Market closed" : "Session" };
        } catch { /* Only fall back to visibly labelled reference data. */ }
      }
      const series = (await referenceRates())[symbol];
      const last = series.at(-1), before = series.at(-2);
      if (!last || !before || Date.parse(last.date) - Date.parse(before.date) !== dayMs)
        throw Error("Missing daily FX reference");
      return { s: symbol, provider: "Currency API", price: last.rate, change: 100 * (last.rate / before.rate - 1),
        checked: Date.now(), asOf: Date.parse(last.date), time: last.date, reference: true,
        status: "Daily reference · delayed" };
    });
    if (!marketOpen("forex", Date.now(), symbol)) return { ...price, status: "Market closed" };
    if (!price.reference && price.status !== "Market closed" && Date.now() - price.asOf! > 120000)
      return { ...price, status: "Data delayed" };
    return price;
  }

  async getCandles(symbol: string, tf: Timeframe, limit: number): Promise<Candle[]> {
    assertPair(symbol);
    const key = this.key(symbol);
    if (!key) return [];
    const interval = { "15m": "15min", "1h": "1h", "4h": "4h", "1d": "1day" }[tf];
    const count = Math.min(500, Math.max(1, Math.trunc(limit)));
    return cached(`bars:${symbol}:${tf}:${count}`, 60, async () => {
      const endpoint = new URL("https://api.twelvedata.com/time_series");
      endpoint.search = new URLSearchParams({ interval, symbol, timezone: "UTC", outputsize: String(count) }).toString();
      const { values } = z.object({ values: z.array(bar).min(1) }).parse(await request(endpoint, key));
      return values.reverse().map((b): Candle => [
        b.datetime.replace(" ", "T"), b.open, b.high, b.low, b.close, 0,
      ]);
    });
  }
}
export const forex = new ForexProvider();
