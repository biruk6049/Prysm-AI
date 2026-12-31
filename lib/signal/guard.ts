import type { Signal } from "./schema";
import { marketOpen } from "./hours";
import { newsRisk } from "../forex/calendar";

export const freshness = { crypto: 120000, forex: 120000, stock: 300000 };

export function guard(signal: Signal, now = Date.now(), blocked?: string) {
  const age = now - Date.parse(signal.data_as_of);
  const { action, invalidation: stop, entry_zone: entry, target_zone: target } = signal;
  const long = action === "BUY";
  const directional = long || action === "SELL";
  let reason = blocked;
  const event = newsRisk(now);
  if (!marketOpen(signal.market, now, signal.symbol)) reason = "Market closed";
  else if (event) reason = `News risk: ${event.name} within 30 minutes`;
  else if (!Number.isFinite(age) || age < 0 || age > freshness[signal.market]) reason = "Data delayed";
  else if (directional && (!stop || stop <= 0)) reason = "Missing invalidation level";
  else if (directional && !signal.counter_argument.trim()) reason = "Missing counter-argument";
  else if (directional && (!entry || !target || !stop ||
    entry.low <= 0 || entry.low > entry.high || target.low <= 0 || target.low > target.high ||
    (long ? stop >= entry.low || entry.high >= target.low : stop <= entry.high || entry.low <= target.high)))
    reason = "Incomplete or inconsistent trade levels";
  if (reason) {
    const safe: Signal = {
      ...signal, action: "WAIT", confidence: 0, entry_zone: null, target_zone: null,
      invalidation: null, risk_reward: null, thesis: reason + ". Reassess before acting.",
      counter_argument: "Conditions can change. Check the next verified quote and supporting evidence.",
      evidence: [`Quote time: ${signal.data_as_of}`, `Safety check: ${reason}`],
    };
    return { signal: safe, reason };
  }
  if (directional && entry && target && stop) {
    const mid = (entry.low + entry.high) / 2;
    const reward = Math.abs((target.low + target.high) / 2 - mid);
    return { signal: { ...signal, risk_reward: Number((reward / Math.abs(mid - stop)).toFixed(2)) } };
  }
  return { signal: { ...signal, risk_reward: null, entry_zone: null, invalidation: null, target_zone: null } };
}
