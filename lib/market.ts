export const names: Record<string, string> = {
  BTC: "Bitcoin",
  ETH: "Ethereum",
  NVDA: "NVIDIA",
  AAPL: "Apple",
  SOL: "Solana",
  TSLA: "Tesla",
  MSFT: "Microsoft",
  AMZN: "Amazon",
  GOOGL: "Alphabet",
  META: "Meta",
  AMD: "AMD",
  NFLX: "Netflix",
  XRP: "XRP",
  DOGE: "Dogecoin",
  ADA: "Cardano",
  LTC: "Litecoin",
};
export const assets = Object.keys(names);
export const crypto = (s: string) =>
  ["BTC", "ETH", "SOL", "XRP", "LTC", "DOGE", "ADA"].includes(s) ||
  s.endsWith("-USD");
export const source = (s: string) =>
  crypto(s) ? "Coinbase Exchange" : "Stock Analysis";
export type Row = [string, number, number, number, number, number];
export type Data = Record<string, Row[]>;
export function cash(n: number) {
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: n < 2 ? 4 : 2,
    maximumFractionDigits:
      n > 0 && n < 0.01
        ? Math.min(14, 4 - Math.floor(Math.log10(n)))
        : n < 2
          ? 4
          : 2,
  });
}
export function percent(n: number) {
  return (n >= 0 ? "+" : "") + n.toFixed(2) + "%";
}
export function date(d: string, year = true) {
  return new Date(d.slice(0, 10) + "T00:00Z").toLocaleDateString("en-US", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: year ? "numeric" : undefined,
  });
}
export function shift(d: string, days: number) {
  return new Date(Date.parse(d) + days * 86400000).toISOString().slice(0, 10);
}
export const minDate = "2024-01-01",
  maxDate = "2025-12-31",
  start = "2025-05-21";
export function series(data: Data, s: string, end: string) {
  return data[s].filter((r) => r[0] <= end);
}
export function stats(a: Row[]) {
  const [day, o, h, l, c, v] = a.at(-1)!;
  const prev = a.at(-2)![4];
  return { day, o, h, l, c, v, change: (c / prev - 1) * 100 };
}
export const periods: Record<string, number> = {
  "1W": 7,
  "1M": 30,
  "3M": 90,
  "6M": 180,
  "1Y": 365,
  All: 2000,
};
export function windowData(data: Data, s: string, end: string, period: string) {
  const day = series(data, s, end).at(-1)![0];
  const from = shift(day, -periods[period]);
  const rows =
    data[s + "1"] && from >= "2025-04-13" && day <= "2025-05-30"
      ? data[s + "1"]
      : data[s + "6"] && day < "2025-12-31" && periods[period] <= 90
        ? data[s + "6"]
        : data[s];
  const i = rows.findLastIndex((r) => r[0].slice(0, 10) <= from);
  return rows.slice(Math.max(i, 0)).filter((r) => r[0].slice(0, 10) <= day);
}
export function research(data: Data, s: string, end: string) {
  const a = series(data, s, end);
  const { day, c, change, v, h, l } = stats(a);
  const recent = a.slice(-21, -1);
  const high = Math.max(...recent.map((r) => r[4])),
    low = Math.min(...recent.map((r) => r[4]));
  const average = recent.reduce((sum, r) => sum + r[5], 0) / 20;
  const diff = (v / average - 1) * 100;
  const direction = change >= 0 ? "up" : "down";
  const title =
    c > high
      ? s + " sets a new 20-session high"
      : c < low
        ? s + " falls below its 20-session range"
        : Math.abs(diff) > 35
          ? s +
            " volume " +
            (diff > 0 ? "rises above" : "falls below") +
            " average"
          : s +
            " closes " +
            direction +
            " " +
            Math.abs(change).toFixed(2) +
            "%";
  const body =
    c > high || c < low
      ? "The close moved beyond the previous 20 sessions’ closing range of " +
        cash(low) +
        " to " +
        cash(high) +
        "."
      : names[s] +
        " closed at " +
        cash(c) +
        ", " +
        direction +
        " " +
        Math.abs(change).toFixed(2) +
        "% from the previous close.";
  const summary =
    c > high || c < low
      ? body
      : Math.abs(diff) > 35
        ? "Session volume was " +
          Math.abs(diff).toFixed(1) +
          "% " +
          (diff > 0 ? "above" : "below") +
          " the 20-session average. " +
          s +
          " closed at " +
          cash(c) +
          "."
        : names[s] +
          " moved between " +
          cash(l) +
          " and " +
          cash(h) +
          " before closing at " +
          cash(c) +
          ".";
  return {
    s,
    day,
    end,
    title,
    body,
    summary,
    range:
      "The session low was " +
      cash(l) +
      " and the high was " +
      cash(h) +
      ". The closing price was " +
      cash(c) +
      ".",
    volume:
      "Volume was " +
      Math.abs(diff).toFixed(1) +
      "% " +
      (diff > 0 ? "above" : "below") +
      " the average of the prior 20 sessions.",
    context:
      "The previous 20 closing prices ranged from " +
      cash(low) +
      " to " +
      cash(high) +
      ". A closing range excludes price moves within each session.",
    id: s + ":" + end,
  };
}
export type Entry = ReturnType<typeof research>;
