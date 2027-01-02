"use client";
import { useEffect, useState } from "react";
import { ArrowUpRight, RefreshCw, Search, Sparkles } from "lucide-react";
import { barTime, clock, defaultLimits, sizeTicket, stocks, type Limits, type Rule, type Snapshot, type Ticket } from "../lib/day-trader/setup";
import type { Study, scanStocks } from "../lib/day-trader/provider";
import type { Research, Disclosures } from "../lib/day-trader/research";
import type { Records } from "../lib/day-trader/records";
import { marketOpen } from "../lib/signal/hours";
import { cash, date } from "../lib/market";
import { findList, useList } from "./explorer";
import { CompanyResearch, HouseFilings, PublicRecords } from "./day-research";

const tabs = { scan:"Scanner", study:"Plan & replay", research:"News & SEC", records:"Public data",
  house:"House filings", journal:"Paper journal" };
type Tab = keyof typeof tabs;
type Scan = Awaited<ReturnType<typeof scanStocks>>;
type Result = Scan | Study | Research | Records | Disclosures;
const limitNames: Record<keyof Limits,string> = {
  budget:"Budget ($)", loss:"Risk per trade ($)", daily:"Daily risk ($)", trades:"Trades per day",
  position:"Position cap (%)", reserve:"Reserve (%)", order:"Order cap ($)", minR:"Minimum R",
};

function useDeskData(query: string, auto: boolean) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{query:string; data?:Result; error?:string}>();
  useEffect(() => {
    if (!query) return;
    const ctrl = new AbortController();
    async function load() {
      try {
        const r = await fetch(`/api/day-trader?${query}`, {cache:"no-store", signal:ctrl.signal});
        const data = await r.json();
        if (!ctrl.signal.aborted) setResult(r.ok ? {query,data} : {query,error:data.error || "Data unavailable."});
      } catch {
        if (!ctrl.signal.aborted) setResult({query,error:"Could not reach the data source. Try refreshing."});
      }
    }
    void load();
    const id = auto ? setInterval(() => {
      if (!document.hidden && marketOpen("stock", Date.now())) void load();
    }, 60000) : undefined;
    return () => { ctrl.abort(); clearInterval(id); };
  }, [query, auto, attempt]);
  return { result: result?.query === query ? result : undefined,
    reload: () => { setResult(undefined); setAttempt(n => n + 1); } };
}

function Chart({ data }: { data:Study }) {
  const {bars, view:{range, plan}} = data;
  const low = Math.min(plan?.stop ?? Infinity, ...bars.map(b => b.low));
  const high = Math.max(plan?.target ?? 0, ...bars.map(b => b.high));
  const x = (slot:number) => 8 + slot * 584 / Math.max(8, bars.at(-1)!.slot);
  const y = (price:number) => 168 - 154 * (price-low) / (high-low || 1);
  return <svg className="dtChart" viewBox="0 0 600 180" role="img" aria-label="Five-minute closing prices, opening range and plan levels">
    {range && <rect x="0" y={y(range.high)} width="600" height={y(range.low)-y(range.high)} fill="var(--iris)" opacity=".12"/>}
    {plan && [plan.stop,plan.entry,plan.target].map((price,i) =>
      <line key={i} x1={x(plan.slot)} x2="600" y1={y(price)} y2={y(price)}
        stroke={["var(--sell)","var(--steel)","var(--accent-text)"][i]} strokeDasharray="5 4"/>)}
    <path d={bars.map((b,i) => `${bars[i-1]?.slot === b.slot-1 ? "L" : "M"}${x(b.slot)},${y(b.close)}`).join(" ")}
      stroke="var(--aqua)" fill="none" strokeWidth="2.4" strokeLinejoin="round"/>
    {plan && <circle cx={x(plan.slot)} cy={y(plan.entry)} r="5" fill="var(--accent-text)" />}
  </svg>;
}

function Simulation({ data }: { data:Study }) {
  const sim = data.simulation;
  if (!sim) return <p>Replay requires a confirmed trigger and at least 20 complete earlier sessions.</p>;
  const {counts, history, n} = sim;
  const total = history.Target + history.Stop + history.Flat;
  return <>
    <div className="dtBar"><strong>{sim.verdict}</strong><span>Mean {sim.avgR.toFixed(2)}R</span></div>
    <svg viewBox={`0 0 ${n} 150`} className="dtOdds" aria-hidden="true">
      <rect width={n} height="150" fill="var(--steel)"/>
      <rect width={counts.Target} height="150" fill="var(--aqua)"/>
      <rect x={counts.Target} width={counts.Stop} height="150" fill="var(--sell)"/>
    </svg>
    <div className="dtStats">{(["Target","Stop","Flat"] as const).map(k => <span key={k}>
      {k === "Flat" ? "Neither" : k + " first"}<strong>{(counts[k]*100/n).toFixed(1)}%</strong>
      <small>{history[k]} of {total} past triggers</small></span>)}</div>
    <p>10,000 paths to {clock(sim.until)} ET, sampling five-minute moves near the same time of day from {sim.sessions} earlier full sessions. Median final price {cash(sim.median)} · 5th–95th percentile {cash(sim.p5)}–{cash(sim.p95)}.</p>
    <p>R is the entry-to-stop distance. Both levels touched in one bar count as stop first. Simulations exclude fees, slippage and gaps through stops. Actual losses may be larger.</p>
  </>;
}

function Reminder({view}:{view:Snapshot}) {
  const [message,set] = useState("");
  async function add(targetPrice:number, condition:string) {
    set("Saving…");
    try {
      const response = await fetch("/api/alerts", {method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"create",kind:"price",symbol:view.symbol,condition,targetPrice})});
      if (!response.ok) { set((await response.json()).error || "Reminder unavailable."); return; }
      window.dispatchEvent(new Event("prysm:alerts"));
      set(`Price reminder saved: ${condition} ${cash(targetPrice)}.`);
    } catch { set("Reminder unavailable."); }
  }
  return <div className="dtBar">
    {view.plan ? <>
      <button onClick={() => add(view.plan!.stop,"below")}>Watch stop</button>
      <button onClick={() => add(view.plan!.target,"above")}>Watch target</button>
    </> : view.range && <button onClick={() => add(view.range!.high,"above")}>Watch range high</button>}
    <small role="status">{message || "Price reminders stay active until triggered or removed."}</small>
  </div>;
}

function readTickets(key:string): Ticket[] {
  const list = JSON.parse(localStorage.getItem(key) || "[]");
  if (!Array.isArray(list) || list.some(t => !t?.plan?.date || !t.plan.symbol ||
    ![t.shares,t.cost,t.loss,t.plan.entry,t.plan.stop,t.plan.target].every(Number.isFinite))) throw Error();
  return list;
}

export function DayTrader({owner,watch,ask}:{owner:string;watch:string[];ask:(q:string)=>void}) {
  const directory = useList();
  const [tab,go] = useState<Tab>("scan");
  const [symbol,select] = useState("NVDA");
  const [search,write] = useState("");
  const [member,filter] = useState("");
  const [day,pick] = useState("");
  const [scope,list] = useState("Core");
  const [rule,change] = useState<Rule>({stop:"mid",reward:2});
  const [limits,adjust] = useState(defaultLimits);
  const [tickets,save] = useState<Ticket[]>([]);
  const [warning,warn] = useState("");
  const journal = "prysm:day-trader:" + owner;
  useEffect(() => {
    try { save(readTickets(journal)); } catch { warn("Browser journal unavailable."); }
  }, [journal]);
  const watched = findList(directory,"","Stocks").filter(([s])=>watch.includes(s)).map(([s])=>s).slice(0,12);
  const symbols = tab !== "scan" ? symbol : (scope === "Core" ? stocks : watched).join(",");
  const params = new URLSearchParams({mode:tab, symbols});
  if (tab === "house") params.set("member",member);
  if (tab === "study" || tab === "scan") {
    params.set("stop",rule.stop);
    params.set("reward",String(rule.reward));
    if (tab === "study" && day) params.set("date",day);
  }
  const {result,reload} = useDeskData(tab === "journal" || !symbols ? "" : params.toString(),
    tab === "scan" || (tab === "study" && !day));
  const data = result?.data;
  const study = data && "view" in data ? data : undefined;
  const view = study?.view, plan = view?.plan;
  const sizing = view && sizeTicket(view,limits,tickets,Date.now());
  const ticket = sizing?.ticket;
  function open(s:string) {
    select(s); pick(""); write(""); go("study");
  }
  function confirm() {
    if (!view || !ticket || !window.confirm(`Log ${ticket.shares} ${symbol} at ${cash(ticket.plan.entry)} for ${view.date}? Paper only.`)) return;
    try {
      const existing = readTickets(journal);
      const check = sizeTicket(view,limits,existing,Date.now());
      if (JSON.stringify(check.ticket) !== JSON.stringify(ticket)) {
        save(existing); warn(check.block || "Sizing changed. Review the updated ticket."); return;
      }
      const updated = [ticket,...existing];
      localStorage.setItem(journal,JSON.stringify(updated)); save(updated); warn(""); go("journal");
    } catch { warn("Could not save to this browser. Check your storage settings."); }
  }
  return <div className="dt">
    <div className="dtBar dtTabs">{(Object.keys(tabs) as Tab[]).map(k =>
      <button key={k} aria-pressed={tab===k} onClick={()=>go(k)}>{tabs[k]}</button>)}</div>
    <div className="dtBar">
      {tab === "house" ? <form onSubmit={e=>{e.preventDefault();filter(String(new FormData(e.currentTarget).get("name") || "").trim());}}>
        <input name="name" defaultValue={member} maxLength={60} placeholder="Member name" aria-label="Member name"/>
        <button>Find filings</button>
      </form> : tab !== "journal" && <form onSubmit={e=>{
        e.preventDefault();
        const match = findList(directory,search,"Stocks")[0];
        if (!match || !search.trim()) {warn("Choose a stock from the directory.");return;}
        warn("");select(match[0]);pick("");write("");if(tab==="scan")go("study");
      }}>
        <input list="dtSymbols" placeholder="Search US stocks" aria-label="Search US stocks"
          value={search} onChange={e=>write(e.target.value)} maxLength={55}/>
        <datalist id="dtSymbols">{findList(directory,search,"Stocks").slice(0,20).map(([s,n])=>
          <option key={s} value={s}>{n}</option>)}</datalist>
        <button aria-label="Open stock"><Search/></button>
      </form>}
      {tab === "scan" && <select value={scope} aria-label="Scan list" onChange={e=>list(e.target.value)}>
        <option>Core</option><option>Watchlist</option></select>}
      {["study","research","records"].includes(tab) && <strong>{symbol}</strong>}
      {tab === "study" && <>
        <select aria-label="Session" value={day} onChange={e=>pick(e.target.value)}>
          <option value="">Latest session</option>
          {(study?.dates ?? (day ? [day] : [])).map(d=><option key={d} value={d}>{date(d)}</option>)}
        </select>
        <select aria-label="Stop rule" value={rule.stop} onChange={e=>change({...rule,stop:e.target.value as Rule["stop"]})}>
          <option value="mid">Stop: midpoint</option><option value="low">Stop: range low</option>
        </select>
        <select aria-label="Reward multiple" value={rule.reward} onChange={e=>change({...rule,reward:Number(e.target.value)})}>
          {[1,1.5,2,2.5,3,4,5].map(r=><option key={r} value={r}>Target: {r}R</option>)}
        </select>
      </>}
      {tab !== "journal" && <button aria-label="Refresh data" onClick={reload}><RefreshCw/></button>}
    </div>
    {warning && <button onClick={()=>warn("")}>{warning} · Dismiss</button>}
    {tab !== "journal" && <div role="status">{!symbols ? "Add US stocks to your watchlist to scan them."
      : !result ? "Loading data…" : result.error}</div>}
    {data && "views" in data && <section className="panel">
      <div className="dtBar"><h2>Opening range scanner</h2><small>{data.views.length} stocks · 5 min · New York time</small></div>
      <p>Open a stock to replay the first close above its 09:30–09:45 high. Daily setups use earlier full sessions. {scope === "Watchlist" && "Up to 12 watchlist stocks."}</p>
      {data.views.map(v=><button key={v.symbol} className="dtScan" onClick={()=>open(v.symbol)}>
        <span><strong>{v.symbol}</strong><small>{date(v.date,false)} · {barTime(v.last.slot)}</small>
          {!!v.tags.length && <small className="dtMobileTags">{v.tags.join(" · ")}</small>}</span>
        <span>{cash(v.last.close)}<small>Last close</small></span>
        <span>{v.range ? cash(v.range.high) : "—"}<small>Range high</small></span>
        <span>{v.tags.join(" · ") || "—"}<small>Daily setups</small></span>
        <span data-state={v.status}>{v.status}<small>{v.plan ? `Break ${barTime(v.plan.slot)}` : "No entry"}</small></span><ArrowUpRight/>
      </button>)}
      {!!data.missing.length && <p>Data unavailable: {data.missing.join(", ")}.</p>}
    </section>}
    {study && view && <div className="dtGrid">
      <section className="panel">
        <div className="dtBar"><h2>{symbol} · {cash(view.last.close)}</h2><strong data-state={view.status}>{view.status}</strong></div>
        <p>{date(view.date)} · Through {barTime(view.last.slot)} ET · Five-minute closes</p>
        <Chart data={study}/>
        <p>{view.range ? `Opening range ${cash(view.range.low)} – ${cash(view.range.high)}` : "Opening range unavailable."}
          {plan ? ` · Break ${barTime(plan.slot)} · Exit by ${clock(plan.flat)} ET` : " · No eligible breakout."}</p>
        {plan && <div className="dtStats"><span>Entry<strong>{cash(plan.entry)}</strong></span>
          <span>Stop<strong>{cash(plan.stop)}</strong></span><span>Target<strong>{cash(plan.target)}</strong></span></div>}
        {!day && (view.status==="Waiting" || view.status==="Open") && marketOpen("stock",Date.now()) &&
          Date.now() >= view.last.end && Date.now() - view.last.end <= 300000 &&
          <Reminder key={JSON.stringify(plan) || symbol} view={view}/>}
        <button onClick={()=>ask(`Review ${symbol} against its current daily trend. ${plan ? `On ${view.date} the 15-minute opening range broke at ${cash(plan.entry)}, with a hypothetical stop ${cash(plan.stop)} and target ${cash(plan.target)}.` : "Explain opening range breakout risk."} What could invalidate the setup?`)}>
          <Sparkles/> Ask Prysm AI</button>
      </section>
      <section className="panel"><h2>Time Machine</h2><Simulation data={study}/></section>
      {plan && <section className="panel dtWide"><h2>{ticket?.practice ? "Historical practice" : "Paper ticket"}</h2>
        <details><summary>Budget & risk limits</summary><div className="dtLimits">
          {(Object.keys(limitNames) as (keyof Limits)[]).map(k=><label key={k}>{limitNames[k]}
            <input type="number" min="0" step="any" value={Number.isFinite(limits[k]) ? limits[k] : ""}
              onChange={e=>adjust({...limits,[k]:e.target.valueAsNumber})}/></label>)}
        </div></details>
        {ticket ? <div className="dtBar"><strong>{ticket.shares} shares · {cash(ticket.cost)}</strong>
          <span>Planned risk {cash(ticket.loss)}</span>
          <button className="primary" onClick={confirm}>Log paper trade</button></div> : <p>{sizing?.block}</p>}
      </section>}
    </div>}
    {data && "volumes" in data && <>
      <PublicRecords data={data}/>
      <div><button onClick={()=>ask(`Explain ${symbol} off-exchange short volume, lobbying reports and federal contracts. What are the limits of these data?`)}>
        <Sparkles/> Ask Prysm AI</button></div>
    </>}
    {data && "news" in data && <CompanyResearch data={data} ticker={symbol.replace(/\.US$/,"")}/>}
    {data && "filings" in data && <section className="panel"><h2>US House disclosures</h2><HouseFilings data={data}/></section>}
    {tab === "journal" && <section className="panel"><h2>Paper journal</h2>
      <p>Saved in this browser for this account. Each entry reserves cost and planned risk for the session.</p>
      {!tickets.length && <p>Choose a triggered setup in the scanner to log a paper trade.</p>}
      {tickets.map(t=><div key={`${t.plan.date}-${t.plan.symbol}`} className="dtLine">
        <span><strong>{t.shares} {t.plan.symbol} · {cash(t.plan.entry)}</strong>
          <small>{t.plan.date} · {barTime(t.plan.slot)} ET · {t.practice ? "Historical" : "Paper"}</small></span>
        <span>Risk {cash(t.loss)}<small>Stop {cash(t.plan.stop)} · Target {cash(t.plan.target)}</small></span>
      </div>)}
      {!!tickets.length && <button onClick={()=>{
        if (!window.confirm("Clear the paper journal and reset its daily limits in this browser?")) return;
        try { localStorage.removeItem(journal); save([]); } catch { warn("Unable to clear the journal."); }
      }}>Clear journal</button>}
    </section>}
    <p>Paper only · No orders are sent. Yahoo Finance bars can be delayed. The scanner and latest session refresh every minute while visible during market hours. Session times are Eastern.</p>
  </div>;
}
