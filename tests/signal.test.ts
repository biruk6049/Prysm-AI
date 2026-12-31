import assert from "node:assert/strict";
import test from "node:test";
import { analyze, context, technicals } from "../lib/signal/analysis";
import { guard } from "../lib/signal/guard";
import { marketOpen, nasdaqTime } from "../lib/signal/hours";
import { fingerprint } from "../lib/signal/log";
import { SignalSchema, type Signal } from "../lib/signal/schema";
import type { Row } from "../lib/market";

const time = Date.parse("2026-06-15T15:30:00.000Z");
const signal: Signal = {
  symbol: "BTC", market: "crypto", action: "BUY", confidence: 70, horizon: "swing",
  timeframe: "1d", entry_zone: { low: 99, high: 101 }, invalidation: 95,
  target_zone: { low: 109, high: 111 }, risk_reward: 99, thesis: "Higher lows.",
  counter_argument: "Volume is falling.", evidence: ["Price 100", "Support 96"],
  data_as_of: new Date(time).toISOString(),
};
const bars: Row[] = Array.from({ length: 20 }, (_, i) =>
  [`2026-05-${String(i + 1).padStart(2, "0")}`, 100, 102, 98, 100, 80]);
const quote = { s: "BTC", price: 100, change: 1, status: "24h", provider: "Coinbase",
  checked: time, time: signal.data_as_of, asOf: time };
const input = context(quote, "crypto", bars);
const reply = (s: Signal) => JSON.stringify({ signal: s, explanation: "Price rose during the session." });

test("schema rejects unsupported verdicts, confidence, unbounded evidence and invalid timestamps", () => {
  for (const bad of [{ action: "STRONG BUY" }, { confidence: 110 }, { evidence: ["one"] },
    { evidence: Array(6).fill("x") }, { data_as_of: "yesterday" }, { thesis: "a".repeat(281) }])
    assert.equal(SignalSchema.safeParse({ ...signal, ...bad }).success, false);
});

test("both directions require a valid stop, counterpoint and ordered levels; recompute R", () => {
  const sell: Signal = { ...signal, action: "SELL", invalidation: 105, target_zone: { low: 89, high: 91 } };
  for (const s of [signal, sell]) {
    assert.equal(guard(s, time).signal.action, s.action);
    assert.equal(guard(s, time).signal.risk_reward, 2);
    for (const bad of [{ invalidation: null }, { invalidation: 100 }, { counter_argument: "  " },
      { target_zone: null }, { entry_zone: { low: 102, high: 98 } }]) {
      const checked = guard({ ...s, ...bad }, time);
      assert.equal(checked.signal.action, "WAIT");
      assert.equal(checked.signal.entry_zone, null);
      assert.ok(checked.reason);
    }
  }
});

test("freshness boundaries, future timestamps and delayed fallbacks fail safely", () => {
  for (const market of ["crypto", "stock", "forex"] as const) {
    const limit = market === "stock" ? 300000 : 120000;
    assert.equal(guard({ ...signal, market }, time + limit).signal.action, "BUY");
    assert.equal(guard({ ...signal, market }, time + limit + 1).reason, "Data delayed");
  }
  assert.equal(guard(signal, time - 1000).signal.action, "WAIT");
  assert.equal(context({ ...quote, asOf: undefined }, "crypto", bars).blocked, "Data delayed");
  assert.equal(context({ ...quote, status: "Halted" }, "stock", bars).blocked, "Market closed");
});

test("equity sessions account for DST, holidays and early closes; FX weekends and metal breaks", () => {
  assert.equal(nasdaqTime("Jun 15, 2026 11:30 AM ET"), time);
  assert.equal(nasdaqTime("Dec 15, 2026 11:30 AM ET"), Date.parse("2026-12-15T16:30Z"));
  for (const date of ["2026-04-03T15:00Z", "2026-07-03T16:00Z", "2026-11-27T18:15Z",
    "2026-12-25T15:00Z", "2026-06-14T17:00Z", "2026-06-15T20:01Z"])
    assert.equal(marketOpen("stock", Date.parse(date)), false, date);
  assert.equal(marketOpen("forex", Date.parse("2026-06-14T20:59Z")), false);
  assert.equal(marketOpen("forex", Date.parse("2026-06-14T21:00Z")), true);
  assert.equal(marketOpen("forex", Date.parse("2026-06-19T21:00Z")), false);
  assert.equal(marketOpen("forex", Date.parse("2026-06-15T21:15Z"), "XAU/USD"), false);
  assert.equal(guard({ ...signal, market: "stock" }, Date.parse("2026-06-14T17:00Z")).reason, "Market closed");
});

test("invalid output retries once; never trusts model symbol or a newer fabricated timestamp", async () => {
  const calls: boolean[] = [];
  const ok = await analyze(input, async retry => { calls.push(retry); return retry ? reply(signal) : "invalid"; }, () => time);
  assert.deepEqual(calls, [false, true]);
  assert.equal(ok?.signal.action, "BUY");
  for (const raw of ["{}", "BUY", reply({ ...signal, symbol: "ETH" }),
    reply({ ...signal, data_as_of: new Date(time + 60000).toISOString() })]) {
    let attempts = 0;
    assert.equal(await analyze(input, async () => { attempts++; return raw; }, () => time), null);
    assert.equal(attempts, 2);
  }
});

test("downgraded output removes the directional explanation and evidence", async () => {
  const result = await analyze(input, async () => reply(signal), () => time + 120001);
  assert.equal(result?.signal.action, "WAIT");
  assert.equal(result?.reason, "Data delayed");
  assert.doesNotMatch(JSON.stringify(result), /Higher lows|Price rose/);
});

test("the analyst rejects leverage suggestions even in secondary fields", async () => {
  for (const text of ["Use 5x leverage.", "Try increasing leverage.", "10:1 leverage is ideal."]) {
    const bad = reply({ ...signal, evidence: [...signal.evidence, text] });
    const result = await analyze(input, async () => bad, () => time);
    assert.equal(result, null);
  }
  const fixed = await analyze(input, async retry => retry ? reply(signal) :
    JSON.stringify({ signal, explanation: "I recommend leverage." }), () => time);
  assert.equal(fixed?.answer, "Price rose during the session.");
});

test("technical calculations compare with prior bars and keep a flat market neutral", () => {
  const t = technicals(bars)!;
  assert.equal(t.support, 98);
  assert.equal(t.resistance, 102);
  assert.equal(t.rsi, 50);
  assert.equal(t.relativeVolume, 1);
  assert.equal(t.meanTrueRange14, 4);
  assert.equal(t.sma50, null);
  assert.equal(technicals([]), null);
});

test("a fresh FX quote cannot rehabilitate old bars or a fabricated pattern", async () => {
  assert.equal(context({...quote,s:"EUR/USD"},"forex",bars).blocked,"Daily candles out of date");
  assert.deepEqual(context({...quote,reference:true},"forex",bars).completedPatterns,[]);
  const falseClaim = reply({...signal,thesis:"Bullish Harami at the recent low."});
  assert.equal(await analyze(input,async()=>falseClaim,()=>time),null);
  assert.equal((await analyze(input,async retry=>retry?reply(signal):falseClaim,()=>time))?.signal.action,"BUY");
});

test("fingerprint covers all fields including contrary evidence", () => {
  const hash = fingerprint(JSON.stringify(signal));
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.notEqual(hash, fingerprint(JSON.stringify({ ...signal, counter_argument: "Changed" })));
});
