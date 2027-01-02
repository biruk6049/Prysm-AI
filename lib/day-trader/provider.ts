import { EnvHttpProxyAgent, fetch } from "undici";
import { z } from "../validation";
import { eastern, stockClose } from "../signal/hours";
import { iso, snapshot, type Rule, type Session } from "./setup";
import { replay } from "./replay";

const dispatcher = new EnvHttpProxyAgent();
const agent = "Mozilla/5.0 (compatible; Prysm/1.0; +https://github.com/biruk6049/Prysm-AI)";
export async function download(url: string, userAgent = agent, maxBytes = 3_000_000) {
  const res = await fetch(url, { dispatcher, redirect: "error", signal: AbortSignal.timeout(9500),
    headers: { "User-Agent": userAgent, Accept: "*/*" } });
  if (!res.ok || !res.body || Number(res.headers.get("content-length")) > maxBytes) {
    await res.body?.cancel();
    throw Error("Data unavailable");
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of res.body) {
    size += chunk.length;
    if (size > maxBytes) throw Error("Response too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

const cache = new Map<string, { until: number; result: Promise<unknown> }>();
export function cached<T>(key: string, seconds: number, load: () => Promise<T>): Promise<T> {
  const current = cache.get(key);
  if (current && current.until > Date.now()) return current.result as Promise<T>;
  if (cache.size >= 100) cache.delete(cache.keys().next().value!);
  const result = load();
  cache.set(key, { until: Date.now() + seconds * 1000, result });
  result.catch(() => { if (cache.get(key)?.result === result) cache.delete(key); });
  return result;
}

const column = z.array(z.number().nullable()).max(7000);
const chart = z.object({
  meta: z.object({ symbol: z.string(), currency: z.literal("USD"), dataGranularity: z.literal("5m"),
    regularMarketTime: z.number().positive() }),
  timestamp: column,
  indicators: z.object({ quote: z.array(z.object({ open: column, high: column, low: column,
    close: column, volume: column })) }),
});

export function parseChart(data: unknown, symbol: string, now: number): Session[] {
  const { meta, timestamp, indicators } = chart.parse(data);
  if (meta.symbol !== symbol) throw Error("Symbol mismatch");
  const q = indicators.quote[0];
  const cutoff = Math.min(now, meta.regularMarketTime * 1000);
  const days = new Map<number, Session>();
  for (let i = 0; i < timestamp.length; i++) {
    const t = timestamp[i];
    if (!t || t % 300 || (t + 300) * 1000 > cutoff) continue;
    const open = q.open[i], high = q.high[i], low = q.low[i], close = q.close[i];
    if (!open || !high || !low || !close || low <= 0 || low > Math.min(open, close) || high < Math.max(open, close)) continue;
    const { date, minutes } = eastern(t * 1000);
    let session = days.get(date);
    if (!session) {
      session = { date: iso(date), close: stockClose(date), bars: [] };
      days.set(date, session);
    }
    if (minutes < 570 || minutes >= session.close) continue;
    const slot = (minutes - 570) / 5;
    if ((session.bars.at(-1)?.slot ?? -1) >= slot) continue;
    session.bars.push({ slot, high, low, close, volume: q.volume[i] ?? 0, end: (t + 300) * 1000 });
  }
  return [...days.values()].filter(d => d.bars.length).sort((a, b) => a.date.localeCompare(b.date));
}

export function sessions(symbol: string) {
  return cached(`chart:${symbol}`, 55, async () => {
    const ticker = symbol.replace(/\.US$/, "").replaceAll(".", "-");
    if (!/^[A-Z0-9-]{1,20}$/.test(ticker)) throw Error("Invalid ticker");
    const endpoint = (host:string) => `https://${host}.finance.yahoo.com/v8/finance/chart/${ticker}?range=60d&interval=5m`;
    const buf = await download(endpoint("query1")).catch(() => download(endpoint("query2")));
    const days = parseChart(JSON.parse(buf.toString()).chart.result[0], ticker, Date.now());
    if (!days.length) throw Error("No completed bars");
    return days;
  });
}

export async function scanStocks(symbols: string[], rule: Rule) {
  const result = await Promise.allSettled(symbols.map(async symbol => {
    const days = await sessions(symbol);
    return snapshot(symbol, days.at(-1)!, days, rule);
  }));
  return { views: result.flatMap(r => r.status === "fulfilled" ? [r.value] : []),
    missing: symbols.filter((_, i) => result[i].status === "rejected") };
}

export async function study(symbol: string, rule: Rule, date?: string, toClose = false) {
  const days = await sessions(symbol);
  const day = date ? days.find(d => d.date === date) : days.at(-1);
  if (!day) throw Error("No data for this day");
  const view = snapshot(symbol, day, days, rule);
  return { view, bars: day.bars, dates: days.slice(-30).map(d => d.date).reverse(),
    simulation: view.plan ? replay(view.plan, days, toClose ? day.close : view.plan.flat) : undefined };
}
export type Study = Awaited<ReturnType<typeof study>>;
