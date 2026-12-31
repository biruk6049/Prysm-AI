import type { Row } from "../market";
import { scanPatterns, validDaily } from "../signal/patterns";
import { fxPrice, type Pair } from "./pairs";
import { contract } from "./tools";

export function parseDailyCsv(text: string, now = Date.now()): Row[] {
  const [header, ...lines] = text.trim().split(/\r?\n/);
  if (!/^date,open,high,low,close(,volume)?$/i.test(header.trim()))
    throw Error("Use the CSV header Date,Open,High,Low,Close with optional Volume.");
  if (lines.length < 8 || lines.length > 5000) throw Error("Include 8 to 5,000 daily candles.");
  const rows = lines.map((line): Row => {
    const fields = line.split(",").map(s => s.trim());
    const [date,o,h,l,c,v] = fields;
    if (fields.length !== header.split(",").length ||
      !fields.slice(1).every(n => /^\d+(?:\.\d+)?$/.test(n) && Number.isFinite(+n)))
      throw Error("Each row must contain a date and decimal prices.");
    return [date,+o,+h,+l,+c,Number(v ?? 0)];
  });
  if (!validDaily(rows) || rows.at(-1)![0] >= new Date(now).toISOString().slice(0,10))
    throw Error("Check prices and dates. Use completed days before today (UTC), oldest first.");
  return rows;
}

export function targets(pair: Pair, entry: number, stop: number) {
  const delta = entry - stop;
  const first = Number(fxPrice(pair, entry + delta));
  const second = Number(fxPrice(pair, entry + 2 * delta));
  if (![entry, stop, first, second].every(x => Number.isFinite(x) && x > 0)
    || delta === 0 || (first - entry) * delta <= 0 || (second - first) * delta <= 0) return null;
  return { direction: delta > 0 ? "Long" : "Short", first, second };
}

export function practicePlan(pair: Pair, match: ReturnType<typeof scanPatterns>[number]) {
  if (match.bias === "neutral") return null;
  const long = match.bias === "bullish";
  const { pip } = contract(pair);
  const entry = Number(fxPrice(pair, long ? match.high + pip : match.low - pip));
  const stop = Number(fxPrice(pair, long ? match.low - pip : match.high + pip));
  const levels = targets(pair, entry, stop);
  if (!levels || (long ? entry <= match.high || stop >= match.low : entry >= match.low || stop <= match.high))
    return null;
  return { entry, stop, ...levels };
}
