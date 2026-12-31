import { type Pair, type ReferencePoint, isForex } from "./pairs";

export const lotTypes = { standard: 1, mini: 0.1, micro: 0.01 };
export function contract(symbol: Pair) {
  if (symbol === "XAU/USD") return { pip: 0.01, units: 100 };
  if (symbol === "XAG/USD") return { pip: 0.001, units: 5000 };
  return { pip: symbol.endsWith("/JPY") ? 0.01 : 0.0001, units: 100000 };
}

export function sizePosition({
  symbol, balance, risk, entry, stop, usdPerQuote, lot = "standard",
}: {
  symbol: Pair; balance: number; risk: number; entry: number; stop: number;
  usdPerQuote?: number; lot?: keyof typeof lotTypes;
}) {
  if (!isForex(symbol) || !Object.hasOwn(lotTypes, lot) || risk > 100 ||
    ![balance, risk, entry, stop].every(n => Number.isFinite(n) && n > 0) || entry === stop)
    throw Error("Use positive values, risk up to 100%, and a stop different from entry.");
  const { pip, units } = contract(symbol);
  const [base, quote] = symbol.split("/");
  const conversion = quote === "USD" ? 1 : base === "USD" ? 1 / entry : usdPerQuote;
  if (!conversion || !Number.isFinite(conversion) || conversion < 0)
    throw Error(`Enter the USD value of one ${quote}.`);
  const budget = balance * risk / 100;
  const distance = Number((Math.abs(stop - entry) / pip).toPrecision(12));
  const pipValue = pip * units * conversion;
  // For USD-base pairs, convert P&L at the planned stop, not today's rate.
  const stopValue = pip * units * (base === "USD" ? 1 / stop : conversion);
  const perLot = distance * stopValue;
  const steps = Math.floor(Number((budget * 100 / perLot).toPrecision(12)));
  if (!Number.isSafeInteger(steps) || !(perLot > 0) || !Number.isFinite(pipValue))
    throw Error("Check the amount and price precision.");
  const standardLots = steps / 100;
  return { pip, units, budget, distance, standardLots, lots: standardLots / lotTypes[lot],
    pipValue: pipValue * lotTypes[lot], riskAmount: standardLots * perLot };
}

const dollarPairs = ["EUR/USD", "GBP/USD", "USD/JPY", "USD/CHF", "AUD/USD", "USD/CAD", "NZD/USD"] as const;
export function strength(series: Record<Pair, ReferencePoint[]>, days: 1 | 7) {
  const first = series["EUR/USD"];
  for (const { date } of first.slice(-10).reverse()) {
    const start = new Date(Date.parse(date) - days * 86400000).toISOString().slice(0, 10);
    const moves: Record<string, number> = { USD: 0 };
    const conversions: Record<string, number> = { USD: 1 };
    for (const pair of dollarPairs) {
      const [a, b] = pair.split("/");
      const end = series[pair].find(p => p.date === date)?.rate;
      const prev = series[pair].find(p => p.date === start)?.rate;
      if (!end || !prev) break;
      const key = a === "USD" ? b : a;
      moves[key] = Math.log(end / prev) * (a === "USD" ? -1 : 1);
      conversions[key] = a === "USD" ? 1 / end : end;
    }
    if (Object.keys(moves).length !== 8) continue;
    const mean = Object.values(moves).reduce((a, b) => a + b, 0) / 8;
    const ranking = Object.entries(moves).map(([currency, value]) =>
      ({ currency, change: Math.expm1((value - mean) * 8 / 7) * 100 }))
      .sort((a, b) => b.change - a.change);
    return { date, start, ranking, conversions };
  }
  return null;
}

const centres = [
  ["Sydney", "Australia/Sydney", 8], ["Tokyo", "Asia/Tokyo", 9],
  ["London", "Europe/London", 8], ["New York", "America/New_York", 8],
] as const;
export function sessions(now: number) {
  return centres.map(([name, timeZone, start]) => {
    const date = new Intl.DateTimeFormat("en-GB", { timeZone, year: "numeric", month: "numeric",
      day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23" });
    const p = Object.fromEntries(date.formatToParts(now).map(x => [x.type, Number(x.value)]));
    const local = Date.UTC(p.year, p.month - 1, p.day);
    const open = Math.floor(now / 60000) * 60000 + ((start - p.hour) * 60 - p.minute) * 60000;
    const close = open + 9 * 3600000;
    const on = ![0, 6].includes(new Date(local).getUTCDay()) && now >= open && now < close;
    return { name, open, close, on };
  });
}
