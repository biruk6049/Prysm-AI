import type { Quote } from "./quotes";
import type { Preferences } from "./settings/schema";
import type { Signal } from "./signal/schema";
import { freshness } from "./signal/guard";
import { marketOpen } from "./signal/hours";
import { newsRisk } from "./forex/calendar";
import { isForex } from "./forex/pairs";
import { crypto } from "./market";

export type Level = {
  kind: "price" | "reference" | "entry" | "stop" | "profit";
  symbol: string;
  condition: "above" | "below";
  targetPrice: number;
  upperPrice?: number;
  expires?: number;
};
export const levelNames = {
  price: "Price", reference: "Daily reference", entry: "Entry zone", stop: "Stop loss", profit: "Take profit",
};

export function quietHours(p: Pick<Preferences, "quietHours"|"quietStart"|"quietEnd"|"timezone">, now: number) {
  if (!p.quietHours) return false;
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: p.timezone, hourCycle: "h23",
    hour: "2-digit", minute: "2-digit" }).format(now);
  const { quietStart: start, quietEnd: end } = p;
  return start <= end ? time >= start && time < end : time >= start || time < end;
}

// Only called with an owner-verified, guarded signal from the immutable log.
export function signalLevel(s: Signal, kind: "entry"|"stop"|"profit"): Level | null {
  if (!s.entry_zone || !s.target_zone || !s.invalidation || !["BUY","SELL"].includes(s.action)) return null;
  const long = s.action === "BUY";
  const symbol = s.symbol;
  if (kind === "entry") return { symbol, kind, condition: "above", targetPrice: s.entry_zone.low,
    upperPrice: s.entry_zone.high, expires: Date.parse(s.data_as_of) + freshness[s.market] };
  if (kind === "stop") return { symbol, kind, condition: long ? "below" : "above", targetPrice: s.invalidation };
  return { symbol, kind, condition: long ? "above" : "below", targetPrice: long ? s.target_zone.low : s.target_zone.high };
}

export function matchesLevel(level: Level, q: Quote | undefined, now: number) {
  if (!q || q.s !== level.symbol || !q.asOf || !(q.price > 0) || !Number.isFinite(q.price)) return false;
  const age = now - q.asOf;
  if (!Number.isFinite(age) || age < 0) return false;
  const market = isForex(q.s) ? "forex" : crypto(q.s) ? "crypto" : "stock";
  if (level.kind === "reference") {
    if (market !== "forex" || !q.reference || age >= 2 * 86400000) return false;
  } else {
    if (q.reference || age > freshness[market] || !marketOpen(market, now, q.s)
      || /closed|halted|delayed/i.test(q.status) || market === "forex" && q.status !== "Session") return false;
    if (level.kind === "entry") return !!level.expires && level.expires > now && !newsRisk(now)
      && q.price >= level.targetPrice && level.upperPrice != null && q.price <= level.upperPrice;
  }
  return level.condition === "above" ? q.price >= level.targetPrice : q.price <= level.targetPrice;
}
