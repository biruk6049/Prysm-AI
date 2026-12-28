import { createHash } from "node:crypto";
import { cash, date, names, percent } from "./market";

/**
 * Build the canonical content string for a market snapshot report.
 * This string is hashed and embedded in the report for integrity verification.
 */
export function reportContent(params: {
  symbol: string;
  price: number;
  change: number;
  provider: string;
  time: string;
  status: string;
  day: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  chartSource: string;
  locked: string;
}): string {
  const { symbol } = params;
  return [
    "PRYSM MARKET SNAPSHOT REPORT",
    `Symbol: ${symbol} (${names[symbol] || symbol})`,
    `Price: ${cash(params.price)}`,
    `Change: ${percent(params.change)}`,
    `Provider: ${params.provider}`,
    `Time: ${params.time}`,
    `Status: ${params.status}`,
    `Day: ${params.day}`,
    `Open: ${cash(params.open)}`,
    `High: ${cash(params.high)}`,
    `Low: ${cash(params.low)}`,
    `Close: ${cash(params.close)}`,
    `Volume: ${Math.round(params.volume).toLocaleString("en-US")}`,
    `Chart Source: ${params.chartSource}`,
    `Locked: ${params.locked}`,
    `Hash: ${createHash("sha256").update(JSON.stringify(params)).digest("hex")}`,
  ].join("\n");
}

/**
 * Build a shareable report metadata object for a market record.
 * The caller can render this to PDF on the client or server.
 */
export function buildReportMetadata(row: { id: string; body: string }) {
  const r = JSON.parse(row.body);
  const [d, o, h, l, c, v] = r.candle;
  const content = reportContent({
    symbol: r.s,
    price: r.price,
    change: r.change,
    provider: r.provider,
    time: r.time,
    status: r.status,
    day: d,
    open: o,
    high: h,
    low: l,
    close: c,
    volume: v,
    chartSource: r.chartSource,
    locked: r.locked,
  });
  const hash = createHash("sha256").update(content).digest("hex");
  return {
    id: row.id,
    symbol: r.s,
    name: names[r.s] || r.s,
    price: r.price,
    change: r.change,
    provider: r.provider,
    time: r.time,
    status: r.status,
    day: d,
    open: o,
    high: h,
    low: l,
    close: c,
    volume: v,
    chartSource: r.chartSource,
    locked: r.locked,
    hash,
    code: `PRYSM-${hash.slice(0, 8).toUpperCase()}`,
    content,
    generatedAt: new Date().toISOString(),
  };
}
