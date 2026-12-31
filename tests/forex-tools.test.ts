import assert from "node:assert/strict";
import test from "node:test";
import { sizePosition, strength, sessions } from "../lib/forex/tools";
import { crossRates } from "../lib/forex/provider";
import { events, newsRisk } from "../lib/forex/calendar";
import { guard } from "../lib/signal/guard";
import type { Signal } from "../lib/signal/schema";

const account = { balance: 10000, risk: 1 };
test("EUR/USD: 50 pips at $10 per pip → 0.2 lots for $100", () => {
  const input = { ...account, symbol: "EUR/USD" as const, entry: 1.085, stop: 1.08 };
  const r = sizePosition(input);
  assert.equal(r.distance, 50);
  assert.equal(r.pipValue, 10);
  assert.equal(r.lots, 0.2);
  assert.equal(r.riskAmount, 100);
  assert.equal(sizePosition({ ...input, lot: "mini" }).lots, 2);
  assert.equal(sizePosition({ ...input, lot: "micro" }).lots, 20);
});
test("USD/JPY: 1,000 yen per pip, converted to USD at the stop for sizing", () => {
  const r = sizePosition({ ...account, symbol: "USD/JPY", entry: 150, stop: 150.5 });
  assert.equal(r.distance, 50);
  assert.equal(r.lots, 0.30);
  assert.ok(Math.abs(r.pipValue - 1000 / 150) < 1e-10);
  assert.ok(Math.abs(r.riskAmount - 15000 / 150.5) < 1e-10);
});
test("gold: $5 stop × 100 oz × 0.2 lots = $100", () => {
  const r = sizePosition({ ...account, symbol: "XAU/USD", entry: 2400, stop: 2395 });
  assert.equal(r.distance, 500);
  assert.equal(r.pipValue, 1);
  assert.equal(r.lots, 0.2);
  assert.equal(r.riskAmount, 100);
  assert.equal(sizePosition({ ...account, symbol: "XAG/USD", entry: 30, stop: 30.1 }).pipValue, 5);
});
test("crosses require conversion; invalid data and zero-width stops cannot produce a size", () => {
  const args = { ...account, symbol: "EUR/GBP" as const, entry: .85, stop: .845 };
  assert.throws(() => sizePosition(args));
  assert.equal(sizePosition({ ...args, usdPerQuote: 1.25 }).lots, 0.16);
  for (const invalid of [{ balance: NaN }, { risk: 101 }, { entry: 0 }, { stop: .85 }])
    assert.throws(() => sizePosition({ ...args, usdPerQuote: 1.25, ...invalid }));
});
test("two sessions overlap on a London/New York business day, none on Saturday midday", () => {
  assert.deepEqual(sessions(Date.parse("2027-01-05T14:00Z")).filter(s => s.on).map(s => s.name), ["London", "New York"]);
  assert.equal(sessions(Date.parse("2027-01-09T12:00Z")).filter(s => s.on).length, 0);
});
test("strength ranks all eight on matched days and rejects a missing comparison", () => {
  const rates = crossRates(["2026-12-30", "2026-12-31"].flatMap((date, i) =>
    ["EUR", "GBP", "CHF", "JPY", "CAD", "NZD", "AUD"].map(quote => ({
      base: "USD", quote, date, rate: i && quote === "EUR" ? 0.9 : 1,
    }))));
  assert.equal(strength(rates, 1)?.ranking.length, 8);
  assert.equal(strength(rates, 1)?.ranking[0].currency, "EUR");
  assert.equal(strength(rates, 7), null);
});
test("scheduled events follow daylight saving and force WAIT ±30 minutes", () => {
  const release = Date.parse("2027-01-08T13:30Z");
  assert.equal(newsRisk(release)?.type, "NFP");
  assert.equal(newsRisk(Date.parse("2027-06-10T12:30Z"))?.type, "CPI");
  assert.equal(newsRisk(Date.parse("2027-03-17T18:00Z"))?.type, "FOMC");
  assert.equal(events.length, 32);
  for (const minutes of [-31, -30, 0, 30, 31]) {
    const now = release + minutes * 60000;
    const s: Signal = { symbol: "EUR/USD", market: "forex", action: "BUY", confidence: 85,
      horizon: "swing", timeframe: "1d", entry_zone: { low: 1.03, high: 1.04 },
      target_zone: { low: 1.05, high: 1.06 }, invalidation: 1.02, risk_reward: null,
      thesis: "Trend", counter_argument: "Volume", evidence: ["a", "b"], data_as_of: new Date(now).toISOString() };
    const v = guard(s, now);
    assert.equal(v.signal.action, Math.abs(minutes) <= 30 ? "WAIT" : "BUY");
    if (v.reason) assert.match(v.reason, /NFP/);
  }
});
