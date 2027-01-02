import assert from "node:assert/strict";
import test from "node:test";
import { marketScope } from "../lib/ai/scope";
import { scanRecords, scanResult } from "../lib/ai/scan";
import { directory } from "../lib/directory";
import { hub } from "../lib/hub";
import type { Row } from "../lib/market";
import type { Quote } from "../lib/quotes";
import { answer } from "../lib/ai/answer";
import { hasAdminDb } from "../lib/db";
import { forex } from "../lib/forex/provider";
import { isForex } from "../lib/forex/pairs";

const list = directory();
const now = Date.parse("2027-01-04T16:00:00Z");
const rows: Row[] = Array.from({ length: 35 }, (_, i) => {
  const day = new Date(now - (35 - i) * 86400000).toISOString().slice(0, 10);
  return [day, 100 + i, 102 + i, 99 + i, 101 + i, 1000];
});
function quote(s: string): Quote {
  return { s, price: 136, change: 1.5, time: new Date(now).toISOString(),
    checked: now, asOf: now, provider: "Fixture", status: "Session" };
}

test("automatic scope spans the core markets and respects questions and follow-ups", () => {
  const all = marketScope("Where is the strongest momentum?", list);
  assert.equal(all.length, 30);
  for (const s of ["BTC", "NVDA", "USD/JPY", "XAU/USD"]) assert.ok(all.includes(s));
  assert.deepEqual(marketScope("Scan all markets", list, "ETH", ["BTC"]), all);
  assert.deepEqual(marketScope("What about it?", list, undefined, ["BTC"]), ["BTC"]);
  assert.deepEqual(marketScope("Which one is stronger?", list, undefined, ["BTC", "ETH"]), ["BTC", "ETH"]);
  assert.deepEqual(marketScope("How does this chart look?", list, "ETH"), ["ETH"]);
  assert.deepEqual(marketScope("Check NVDA stock", list, "BTC"), ["NVDA"]);
  assert.deepEqual(marketScope("Compare Bitcoin and btc with ETH", list), ["BTC", "ETH"]);
  assert.deepEqual(new Set(marketScope("Compare btc, Apple, EURUSD and silver", list)),
    new Set(["BTC", "AAPL", "EUR/USD", "XAG/USD"]));
  assert.equal(marketScope("Crypto vs stocks", list).length, 16);
  assert.equal(marketScope("Forex outlook", list).length, 12);
  assert.deepEqual(marketScope("Metals", list), ["XAU/USD", "XAG/USD"]);
});

const records = scanRecords(["BTC", "ETH", "EUR/USD", "AAPL"].map(s => list.get(s)!), {
  quotes: {
    BTC: quote("BTC"), ETH: { ...quote("ETH"), asOf: now - 121000 },
    "EUR/USD": { ...quote("EUR/USD"), reference: true },
  },
  history: { BTC: rows, ETH: rows },
}, now);
const model = { answer: "BTC has momentum but could reverse.", focus: "BTC",
  forecasts: [{ symbol: "BTC", outlook: "Bullish", reason: "Above its moving average" }] };

test("a scan keeps quote sources separate and prevents expired or unavailable calls", () => {
  const raw = JSON.stringify(model);
  const result = scanResult(records, raw, now);
  assert.equal(result.scan.focus, "BTC");
  assert.deepEqual(result.scan.rows.map(r => r.outlook), ["Bullish", "Wait", "Wait", "Wait"]);
  assert.equal(result.scan.rows[1].reason, "Data delayed");
  assert.match(result.facts, /Daily reference/);
  assert.match(result.facts, /AAPL · Wait · Quote unavailable/);
  const expired = scanResult(records, raw, now + 121000);
  assert.ok(expired.scan.rows.every(r => r.outlook === "Wait"));
  assert.equal(expired.scan.focus, undefined);
  assert.doesNotMatch(expired.answer, /momentum/);
});

test("invalid model decisions are replaced with a labelled technical screen", () => {
  for (const bad of ["", JSON.stringify({ ...model, focus: "ETH" }),
    JSON.stringify({ ...model, forecasts: [...model.forecasts, ...model.forecasts] }),
    JSON.stringify({ ...model, answer: "Buy immediately" })]) {
    const result = scanResult(records, bad, now);
    assert.equal(result.scan.model, false);
    assert.match(result.answer, /AI interpretation unavailable/);
    assert.match(result.scan.rows[0].reason, /RSI/);
    assert.equal(result.scan.rows[0].outlook, "Bullish");
    assert.equal(result.scan.rows[1].outlook, "Wait");
  }
});

test("the answer endpoint supports comparisons and broad scans without a selected symbol", {
  skip: hasAdminDb || !!(process.env.NVIDIA_API_KEY || process.env.nvidia_api_key ||
    process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY),
}, async t => {
  t.after(() => hub.cache.clear());
  t.mock.method(forex, "getQuote", async (s: string) => quote(s));
  t.mock.method(forex, "getCandles", async () => rows);
  for (const s of marketScope("All markets", list)) {
    if (isForex(s)) continue;
    hub.cache.set("q:" + s, { expires: Infinity, result: Promise.resolve(quote(s)) });
    hub.cache.set("h:" + s, { expires: Infinity, result: Promise.resolve(rows) });
  }
  for (const [q, count] of [["Compare BTC and ETH", 2], ["What looks strongest today?", 30]] as const) {
    const request = new Request("http://localhost/api/ask", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ q }),
    });
    const response = await answer(request, "fixture");
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.scan.rows.length, count);
    assert.equal(data.scan.model, false);
    assert.equal(data.signal, undefined);
    assert.match(data.facts, /BTC/);
    assert.match(data.facts, /ETH/);
    if (count === 30) assert.match(data.facts, /EUR\/USD/);
  }
});
