import test from "node:test";
import assert from "node:assert/strict";
import { completedDaily, patternLesson, scanPatterns } from "../lib/signal/patterns";
import { parseDailyCsv, practicePlan, targets } from "../lib/forex/practice";
import type { Row } from "../lib/market";

const run = Array.from({ length: 7 }, (_, i) => [100 + i, 101.2 + i, 99.8 + i, 101 + i]);
const rows = (last: number[][], flip = false): Row[] =>
  [...run.slice(0, 8 - last.length), ...last].map(([o,h,l,c],i) => {
    const t = `2025-02-0${i+1}`;
    return flip ? [t, 200-o, 200-l, 200-h, 200-c, 0] : [t,o,h,l,c,0];
  });
const crows = [[105,105.1,103.9,104],[104.5,104.6,103.1,103.2],[104,104.1,102.7,102.8]];
const harami = [[106,108.1,105.9,108],[107.6,107.7,107,107.2]];
for (const [bear,bull,bars] of [
  ["Three Black Crows","Three White Soldiers",crows],
  ["Bearish Harami","Bullish Harami",harami],
  ["Bearish Engulfing","Bullish Engulfing",[[106,107.1,105.9,107],[107,107.2,105.6,105.7]]],
  ["Dark Cloud Cover","Piercing Line",[[106,108.1,105.9,108],[108,108.1,106.6,106.7]]],
  ["Evening Star","Morning Star",[[105,107.1,104.9,107],[107,107.5,106.9,107.2],[107,107.1,105.6,105.7]]],
  ["Shooting Star","Hammer",[[107.4,109,106.9,107]]],
  ["Hanging Man","Inverted Hammer",[[107.4,107.5,105,107]]],
] as const) {
  test(`${bear} and ${bull} require the preceding trend`, () => {
    for (const flip of [false,true]) {
      const data = rows(bars.map(b => [...b]),flip);
      const match = scanPatterns(data)[0];
      assert.equal(match.name,flip ? bull : bear);
      const plan = practicePlan("EUR/USD",match)!;
      assert.ok(flip ? plan.entry > match.high && plan.stop < match.low && plan.second > plan.entry :
        plan.entry < match.low && plan.stop > match.high && plan.second < plan.entry);
      for (let i=0; i<8-bars.length; i++) data[i] = [data[i][0],100,101,99,100,0];
      assert.equal(scanPatterns(data).length,0);
    }
  });
}
test("Doji, incomplete days, invalid OHLC, missing sessions and lookalikes", () => {
  const doji = scanPatterns(rows([[107,108,106,107]]))[0];
  assert.equal(doji.name,"Doji");
  assert.equal(practicePlan("USD/JPY",doji),null);
  const data=rows(crows);
  assert.equal(scanPatterns(completedDaily(data,Date.parse("2025-02-08T20:00Z"))).length,0);
  data[7][0]="2025-02-15";
  assert.deepEqual(scanPatterns(data),[]);
  data[7][0]="2025-02-08";
  data[7][1]=110;
  assert.deepEqual(scanPatterns(data),[]);
  assert.deepEqual(scanPatterns(rows([...crows.slice(0,2),[102.9,103,101.6,101.7]])),[]);
  assert.match(patternLesson("What is bulish harami?"), /Bullish Harami/);
});
test("broker CSV is strict, chronological and limited to completed daily candles", () => {
  const csv = "Date,Open,High,Low,Close\n"+rows(harami,true).map(r=>r.slice(0,5).join(",")).join("\n");
  assert.equal(scanPatterns(parseDailyCsv(csv))[0].name,"Bullish Harami");
  assert.throws(()=>parseDailyCsv(csv.replace("02-02","02-01")));
  assert.throws(()=>parseDailyCsv(csv.replace("02-02","02-31")));
  assert.throws(()=>parseDailyCsv(csv,Date.parse("2025-02-08")));
  assert.throws(()=>parseDailyCsv(csv.replace("Open","Price")));
});
test("hypothetical targets project the stop distance and reject impossible prices", () => {
  assert.deepEqual(targets("EUR/USD",1.085,1.08),{direction:"Long",first:1.09,second:1.095});
  assert.deepEqual(targets("USD/JPY",150,150.5),{direction:"Short",first:149.5,second:149});
  assert.equal(targets("EUR/USD",1,2),null);
  assert.equal(targets("EUR/USD",1,1),null);
});
