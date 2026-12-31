import test from "node:test";
import assert from "node:assert/strict";
import { matchesLevel, quietHours, signalLevel, type Level } from "../lib/alert-rules";
import { events } from "../lib/forex/calendar";
import type { Signal } from "../lib/signal/schema";
import { guard } from "../lib/signal/guard";

const now = Date.parse("2026-06-15T15:30Z");
const q = { s: "EUR/USD", price: 1.107, change: 1, time: "", provider: "test", checked: now,
  asOf: now, status: "Session" };
const s: Signal = { symbol:q.s, market:"forex", timeframe:"1d", horizon:"swing", action:"BUY",
  confidence:60, thesis:"Rising closes.", counter_argument:"Near resistance.", evidence:["a","b"],
  entry_zone:{low:1.105,high:1.11}, invalidation:1.1, target_zone:{low:1.12,high:1.125},
  risk_reward:1, data_as_of:new Date(now).toISOString() };

test("entry reminders require a price inside both boundaries before expiry", () => {
  const level=signalLevel(s,"entry")!;
  for (const price of [1.105,1.107,1.11]) assert.ok(matchesLevel(level,{...q,price},now));
  for (const price of [1.104,1.111]) assert.equal(matchesLevel(level,{...q,price},now),false);
  for (const change of [{reference:true},{status:"Market closed"},{asOf:now+1},{asOf:now-120001},
    {asOf:undefined},{s:"GBP/USD"},{price:NaN}]) assert.equal(matchesLevel(level,{...q,...change},now),false);
  assert.equal(matchesLevel(level,{...q,asOf:now+120000},now+120000),false);
  const at=events[0].at;
  assert.equal(matchesLevel({...level,expires:at+5000},{...q,asOf:at},at),false);
});

test("take profit uses the near edge; shorts reverse both alert conditions", () => {
  const short: Signal={...s,action:"SELL",invalidation:1.12,target_zone:{low:1.085,high:1.09}};
  for(const idea of [s,short]){
    const stop=signalLevel(idea,"stop")!, profit=signalLevel(idea,"profit")!;
    assert.equal(matchesLevel(stop,q,now),false);
    assert.equal(matchesLevel(profit,q,now),false);
    assert.ok(matchesLevel(stop,{...q,price:idea.invalidation!},now));
    assert.ok(matchesLevel(profit,{...q,price:idea===s?1.12:1.09},now));
  }
  const wait=guard({...s,action:"WAIT"},now).signal;
  assert.equal(wait.invalidation,null);
  assert.equal(signalLevel(wait,"entry"),null);
});

test("reference reminders and live alerts never substitute for one another", () => {
  const level:Level={symbol:q.s,kind:"reference",condition:"above",targetPrice:1};
  const daily={...q,reference:true,asOf:now-86400000};
  assert.ok(matchesLevel(level,daily,now));
  assert.equal(matchesLevel(level,q,now),false);
  assert.equal(matchesLevel(level,daily,now+86400000),false);
  assert.equal(matchesLevel({...level,kind:"price"},{...q,reference:true},now),false);
});

test("quiet hours follow member timezone, midnight and DST", () => {
  const p={quietHours:true,quietStart:"22:00",quietEnd:"07:00",timezone:"America/New_York"};
  assert.ok(quietHours(p,Date.parse("2026-07-01T02:00Z")));
  assert.equal(quietHours(p,Date.parse("2026-01-01T02:00Z")),false);
  assert.equal(quietHours(p,Date.parse("2026-07-01T11:00Z")),false);
  assert.ok(quietHours({...p,timezone:"Africa/Addis_Ababa"},Date.parse("2026-07-01T19:01Z")));
});
