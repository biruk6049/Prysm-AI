import test from "node:test";
import assert from "node:assert/strict";
import { referenceStudy } from "../lib/forex/reference-study";

test("reference trends use dated fixes and exclude the newest value from range comparisons", () => {
  const series=Array.from({length:21}, (_,i)=>({date:`2026-01-${String(i+1).padStart(2,"0")}`,rate:100+i}));
  assert.equal(referenceStudy("USD/JPY",series)?.high,119);
  assert.match(referenceStudy("USD/JPY",series)!.text,/Rising.*above/);
  assert.match(referenceStudy("USD/JPY",series.map(p=>({...p,rate:300-p.rate})))!.text,/Falling.*below/);
  assert.match(referenceStudy("USD/JPY",series.map(p=>({...p,rate:100})))!.text,/Mixed.*within/);
  assert.equal(referenceStudy("USD/JPY",series.slice(1)),null);
  assert.equal(referenceStudy("USD/JPY",series.reverse()),null);
});
