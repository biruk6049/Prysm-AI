import test from "node:test";
import assert from "node:assert/strict";
import { cached, crossRates, forex } from "../lib/forex/provider";
import { extractPairs, fxPrice, marketSlug, pairFromSlug, pairs } from "../lib/forex/pairs";
import { context } from "../lib/signal/analysis";
import { dailyRates } from "../lib/forex/daily";

test("FX and metals resolve in search and through one-segment routes", async () => {
  assert.equal((await forex.search("")).length, 14);
  for (const s of pairs) {
    assert.equal(pairFromSlug(marketSlug(s)), s);
    assert.deepEqual(extractPairs(`What about ${s.replace("/", "").toLowerCase()}?`), [s]);
  }
  assert.equal((await forex.search("gold"))[0].symbol, "XAU/USD");
  assert.equal(fxPrice("USD/JPY", 152.9), "152.900");
  assert.equal(fxPrice("EUR/USD", 1.08), "1.08000");
});

test("cross rates use matched dates and never invent a missing leg", () => {
  const result = crossRates([
    { date: "2026-12-30", base: "USD", quote: "EUR", rate: 0.8 },
    { date: "2026-12-30", base: "USD", quote: "JPY", rate: 140 },
    { date: "2026-12-31", base: "USD", quote: "EUR", rate: 0.9 },
  ]);
  assert.equal(result["EUR/USD"][0].rate, 1.25);
  assert.deepEqual(result["EUR/JPY"], [{ date: "2026-12-30", rate: 175 }]);
  assert.equal(result["GBP/JPY"].length, 0);
});

test("coalescing shares one request and failures permit recovery", async () => {
  let calls = 0;
  const key = "test-" + crypto.randomUUID();
  const fetchOne = () => cached(key, 10, async () => ++calls);
  assert.deepEqual(await Promise.all([fetchOne(), fetchOne(), fetchOne()]), [1, 1, 1]);
  await assert.rejects(cached(key + ":reject", 10, async () => { throw Error("offline"); }));
  assert.equal(await cached(key + ":reject", 10, async () => 2), 2);
});

test("an API key alone cannot enable live quotes; references remain ineligible even at midnight", async t => {
  const old = process.env.PRYSM_FX_LICENSED;
  delete process.env.PRYSM_FX_LICENSED;
  const oldKey = process.env.TWELVE_DATA_API_KEY;
  process.env.TWELVE_DATA_API_KEY = "test-only";
  t.after(() => {
    if (old) process.env.PRYSM_FX_LICENSED = old;
    if (oldKey) process.env.TWELVE_DATA_API_KEY = oldKey;
    else delete process.env.TWELVE_DATA_API_KEY;
  });
  t.mock.method(globalThis, "fetch", async (u: URL) => {
    assert.equal(u.hostname, "cdn.jsdelivr.net");
    const date = u.pathname.split("@").at(-1)!.split("/")[0];
    return Response.json({date: date === "latest" ? new Date().toISOString().slice(0, 10) : date,
      usd: { usd: 1, eur: .9, gbp: .8, aud: 1.4, nzd: 1.6, cad: 1.3, jpy: 142, chf: .9, xau: .0003, xag: .02 }});
  });
  const quote = await forex.getQuote("USD/JPY");
  assert.equal(quote.reference, true);
  assert.equal(quote.provider, "Currency API");
  assert.equal(quote.price, 142);
  assert.equal(context({ ...quote, status: "Session", asOf: Date.now() }, "forex", []).blocked, "Data delayed");
  assert.deepEqual(await forex.getCandles("USD/JPY", "1d", 20), []);
  await assert.rejects(forex.getQuote("USD/XYZ"), /Unsupported/);
});

test("Currency API retries an incomplete snapshot on its mirror and rejects wrong dates", async t => {
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (u: URL) => {
    calls.push(u.hostname);
    const usd = { usd: 1, eur: .9, gbp: .8, aud: 1.4, nzd: 1.6, cad: 1.3, jpy: 142, chf: .9, xau: .0003, xag: .02 };
    return Response.json({date: "2024-05-20", usd: u.hostname === "cdn.jsdelivr.net" ? {} : usd});
  });
  assert.equal((await dailyRates("2024-05-20")).values.JPY, 142);
  assert.deepEqual(calls, ["cdn.jsdelivr.net", "2024-05-20.currency-api.pages.dev"]);
  await assert.rejects(dailyRates("2024-05-19"));
});
