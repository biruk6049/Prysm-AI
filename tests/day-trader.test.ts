import test from "node:test";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
import { parseChart } from "../lib/day-trader/provider";
import { breakout, dailySetups, defaultLimits, outcome, sizeTicket, snapshot, type Session } from "../lib/day-trader/setup";
import { replay } from "../lib/day-trader/replay";
import { headlines, houseIndex, quarters } from "../lib/day-trader/research";
import { volumeFile, recordFacts } from "../lib/day-trader/records";

const start = Date.parse("2026-10-19T13:30:00Z");
const now = start + 45*60000;
const rule = {stop:"mid", reward:1} as const;
function session(count = 9): Session {
  return {date:"2026-10-19",close:960,bars:Array.from({length:count},(_,slot) => ({
    slot, end:start+(slot+1)*300000, volume:1000,
    low:slot < 3 ? 354.47 : 360, high:slot < 3 ? 362.18 : 365,
    close:slot < 8 ? 361 : 364.176,
  }))};
}
const view = snapshot("TSLA",session(),[],rule);

test("opening range waits for a close, ignores wick breaks and reproduces the reference ticket", () => {
  assert.equal(breakout("TSLA",session(8),rule),undefined);
  assert.deepEqual(view.plan,{symbol:"TSLA", date:"2026-10-19", slot:8, entry:364.18, stop:358.32,
    target:370.04, flat:955, rule});
  assert.equal(breakout("TSLA",session(),{stop:"low",reward:2})?.target,383.6);
  assert.deepEqual(sizeTicket(view,defaultLimits,[],now).ticket,
    {plan:view.plan,shares:8,cost:2913.44,loss:46.88,practice:false});
  const gap = session();
  gap.bars.splice(4,1);
  assert.equal(snapshot("TSLA",gap,[],rule).status,"Gap");
  assert.equal(breakout("TSLA",gap,rule),undefined);
});

test("risk checks enforce freshness, duplicate orders, reserved cash, risk and position caps", () => {
  assert.match(sizeTicket(view,defaultLimits,[],now+301000).block!,/expired/);
  assert.ok(!sizeTicket(view,defaultLimits,[],now+86400000).ticket);
  const first = sizeTicket(view,defaultLimits,[],now).ticket!;
  assert.match(sizeTicket(view,defaultLimits,[first],now).block!,/Already/);
  const other = {...first,plan:{...first.plan,symbol:"AAPL"}};
  assert.equal(sizeTicket(view,defaultLimits,[other],now).ticket?.shares,4);
  assert.match(sizeTicket(view,{...defaultLimits,trades:1},[other],now).block!,/trade limit/);
  assert.match(sizeTicket(view,{...defaultLimits,daily:60},[other],now).block!,/daily cap/);
  assert.equal(sizeTicket(view,{...defaultLimits,position:10},[],now).ticket?.shares,1);
  for (const change of [{reserve:100},{loss:0},{order:10},{budget:NaN},{minR:1.5}])
    assert.equal(sizeTicket(view,{...defaultLimits,...change},[],now).ticket,undefined);
});

test("the stop wins ties and closed sessions can only be logged as historical practice", () => {
  const s = session(10);
  s.bars[9].high = 375;
  assert.equal(outcome(view.plan!,s.bars),"Target");
  s.bars[9].low = 351;
  assert.equal(outcome(view.plan!,s.bars),"Stop");
  const closed = snapshot("TSLA",s,[],rule);
  assert.ok(sizeTicket(closed,defaultLimits,[],now+86400000).ticket?.practice);
});

test("bar parsing rejects wrong securities, off-grid, incomplete and malformed prices", () => {
  const timestamp = [-300,0,300,310,600,900].map(n => n+start/1000);
  const meta = {symbol:"TSLA",currency:"USD",dataGranularity:"5m",regularMarketTime:start/1000+900};
  const values = timestamp.map(()=>100);
  const data = {meta,timestamp,indicators:{quote:[{open:values,low:values,high:values,volume:values,
    close:[100,100,null,100,100,100]}]}};
  assert.deepEqual(parseChart(data,"TSLA",now)[0].bars.map(b=>b.slot),[0,2]);
  assert.equal(parseChart(data,"TSLA",start+299000).length,0);
  assert.throws(()=>parseChart(data,"AAPL",now));
});

test("10,000 seeded replays and same-rule history use only complete earlier sessions", () => {
  const history = Array.from({length:20},(_,i)=>({...session(78),date:`2026-09-${i+1}`}));
  const plan = view.plan!;
  assert.equal(replay(plan,[...history.slice(1),session()]),undefined);
  const result = replay(plan,[...history,session()])!;
  assert.equal(result.n,10000);
  assert.equal(result.counts.Stop + result.counts.Target + result.counts.Flat,10000);
  assert.equal(result.history.Flat,20);
  assert.ok(result.p5 <= result.median && result.median <= result.p95);
  assert.deepEqual(result,replay(plan,[...history,session(),{...session(78),date:"2026-10-20"},
    {...session(77),date:"2026-09-24"}]));
});

test("daily screens require history and identify breakouts and oversold declines", () => {
  assert.deepEqual(dailySetups([1,2,3]),[]);
  assert.ok(dailySetups(Array.from({length:35},(_,i)=>i+1)).includes("20-day breakout"));
  assert.ok(dailySetups(Array.from({length:35},(_,i)=>100-i)).includes("Oversold"));
});

test("House and RSS sources keep trusted links and exclude non-transaction filings", () => {
  const item = (url:string)=>`<item><pubDate>2026-10-19</pubDate><title>Quarterly results</title><link>${url}</link></item>`;
  const feed = headlines(`<rss><channel>${item("https://finance.yahoo.com/news/1")}${item("https://yahoo.com.example.com/")}</channel></rss>`);
  assert.equal(feed.length,1);
  assert.deepEqual(feed[0].tags,["Earnings"]);
  assert.throws(()=>headlines("<!DOCTYPE rss><rss/>"));
  const row = (kind:string)=>`<Member><First>Test</First><Last>Member</Last><FilingType>${kind}</FilingType>
    <DocID>20000000</DocID><FilingDate>10/19/2026</FilingDate></Member>`;
  const archive = zipSync({"2026FD.xml":strToU8(`<FinancialDisclosure>${row("P")}${row("W")}</FinancialDisclosure>`)});
  const results = houseIndex(archive,2026);
  assert.equal(results.length,1);
  assert.equal(results[0].url,"https://disclosures-clerk.house.gov/public_disc/ptr-pdfs/2026/20000000.pdf");
});

test("financials exclude YTD facts and keep the latest restatement", () => {
  const f = {form:"10-Q",start:"2026-04-01",end:"2026-06-30",val:100,filed:"2026-07-01",accn:"0000320193-26-000020"};
  const data = quarters({Revenues:{units:{USD:[f,{...f,filed:"2026-07-20",val:110},{...f,start:"2026-01-01",val:300}]}},
    NetIncomeLoss:{units:{USD:[{...f,val:11}]}}},"0000320193");
  assert.equal(data[0].revenue,110);
  assert.equal(data[0].margin,10);
});

test("FINRA rows must match the file date and cannot exceed total volume", () => {
  const rows = volumeFile("20261231|AAPL|12.5|1|50|Q\n20261231|TSLA|2|0|1|Q\n20261230|AMD|1|0|2|Q","20261231");
  assert.equal(rows.size,1);
  const facts = recordFacts({volumes:[{day:"2026-12-31",value:rows.get("AAPL"),url:"",available:true}],
    name:"Apple",awards:null,reports:[]});
  assert.match(facts,/25\.0%/);
  assert.match(facts,/unavailable/);
  assert.match(facts,/no matches/);
});
