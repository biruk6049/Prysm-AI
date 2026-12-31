"use client";
import { useEffect, useState } from "react";
import { Clock3, ExternalLink } from "lucide-react";
import { events, newsRisk, sources } from "../../lib/forex/calendar";
import { pairs, type Pair } from "../../lib/forex/pairs";
import { contract, lotTypes, sessions, sizePosition, type strength } from "../../lib/forex/tools";
import { useSignalTime } from "../signal/verdict-card";
import { ForexRisk } from "./risk";
import styles from "./tools.module.css";

type Ranking = ReturnType<typeof strength>;
type StrengthData = { day: Ranking; week: Ranking };
const money = (n: number) => n.toLocaleString("en-US", {
  style: "currency", currency: "USD", maximumFractionDigits: n < 1 ? 4 : 2,
});

function Calculator({ symbol, day }: { symbol: Pair; day?: Ranking }) {
  const [pair, setPair] = useState(symbol);
  const [lot, setLot] = useState<keyof typeof lotTypes>("standard");
  const [balance, setBalance] = useState("10000");
  const [risk, setRisk] = useState("1");
  const [entry, setEntry] = useState("");
  const [stop, setStop] = useState("");
  const [rate, setRate] = useState("");
  const [base, quote] = pair.split("/");
  const cross = base !== "USD" && quote !== "USD";
  const conversion = rate || day?.conversions[quote];
  let result, message;
  try {
    if (entry && stop) result = sizePosition({
      symbol: pair, lot, balance: Number(balance), risk: Number(risk), entry: Number(entry),
      stop: Number(stop), usdPerQuote: Number(conversion),
    });
  } catch (e) { message = (e as Error).message; }
  const { pip, units } = contract(pair);
  return (
    <section className="panel">
      <h2>Position size</h2>
      <div className={styles.fields}>
        <label>Pair<select value={pair} onChange={e => {
          setPair(e.target.value as Pair); setEntry(""); setStop(""); setRate("");
        }}>{pairs.map(s => <option key={s}>{s}</option>)}</select></label>
        <label>Lot type<select value={lot} onChange={e => setLot(e.target.value as keyof typeof lotTypes)}>
          {Object.keys(lotTypes).map(key => <option key={key}>{key}</option>)}
        </select></label>
        <label>Account (USD)<input type="number" min="0" step="any" value={balance} onChange={e => setBalance(e.target.value)} /></label>
        <label>Risk (%)<input type="number" min="0" max="100" step="any" value={risk} onChange={e => setRisk(e.target.value)} /></label>
        <label>Entry price<input type="number" min="0" step="any" value={entry} onChange={e => setEntry(e.target.value)} /></label>
        <label>Stop price<input type="number" min="0" step="any" value={stop} onChange={e => setStop(e.target.value)} /></label>
        {cross && <label>USD per {quote}<input type="number" min="0" step="any" value={rate}
          placeholder={day?.conversions[quote]?.toFixed(7)} onChange={e => setRate(e.target.value)} /></label>}
      </div>
      {cross && !rate && day && <small>Using Frankfurter daily conversion as of {day.date}. Enter a rate to override.</small>}
      <output aria-live="polite">
        {result ? <>
          <b>{Number(result.lots.toFixed(6))} {lot} lots</b>
          <span>{result.distance} pips · {money(result.pipValue)} per pip per {lot} lot</span>
          <span>Estimated risk {money(result.riskAmount)} of {money(result.budget)} budget</span>
          {!result.standardLots && <span>Below one micro lot at this risk budget.</span>}
        </> : message || "Enter entry and stop prices to calculate estimated risk."}
      </output>
      <small>1 pip = {pip}. Standard contract: {units.toLocaleString("en-US")} {pair.startsWith("X") ? "troy ounces" : "units"}.
        Rounded down to 0.01 standard lots. Verify your broker’s contract size, spread and overnight swap.
        Costs and slippage are excluded.</small>
    </section>
  );
}

function Clocks({ now }: { now: number }) {
  const centres = sessions(now);
  const active = centres.filter(s => s.on);
  const clock = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });
  return (
    <section className="panel">
      <h2>Session clock</h2>
      <small><Clock3 size={14} aria-hidden /> {clock.format(now)} · {clock.resolvedOptions().timeZone}</small>
      {centres.map(c => (
        <div key={c.name} className={styles.row} data-open={c.on}>
          <b>{c.name}</b>
          <span>{clock.format(c.open)} – {clock.format(c.close)}</span>
          <span>{c.on ? active.length > 1 ? "Overlap" : "Open" : "Closed"}</span>
        </div>
      ))}
      <small>Typical weekday sessions in your timezone. Local holidays and broker breaks can vary.</small>
      <h2>US economic calendar</h2>
      {events.filter(e => e.at >= now).slice(0, 3).map(e =>
        <a key={e.at} className={styles.row} href={e.url} target="_blank" rel="noreferrer">
          {e.name}<time dateTime={new Date(e.at).toISOString()}>{new Date(e.at).toLocaleString()}</time>
          <ExternalLink size={14} aria-hidden />
        </a>)}
      <small>2027 schedule · Checked Dec 31, 2026. Dates can change. Confirm with the{" "}
        <a href={sources.NFP}>US Bureau of Labor Statistics</a> or <a href={sources.FOMC}>Federal Reserve</a>.
        Other countries and unscheduled events are outside this calendar.</small>
    </section>
  );
}

export function ForexTools({ symbol }: { symbol: Pair }) {
  const now = useSignalTime();
  const event = now && newsRisk(now);
  const [data, setData] = useState<StrengthData>();
  const [period, setPeriod] = useState<"day" | "week">("day");
  const [failed, fail] = useState(false);
  const [retry, reload] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    async function load() {
      try {
        const res = await fetch("/api/forex", { signal: ctrl.signal });
        if (!res.ok) throw Error();
        setData(await res.json());
        fail(false);
      } catch { if (!ctrl.signal.aborted) fail(true); }
    }
    void load();
    const timer = setInterval(load, 3600000);
    return () => { ctrl.abort(); clearInterval(timer); };
  }, [retry]);
  const selected = data?.[period];
  return (
    <>
      {event && <div className="fxWarning" role="alert">WAIT · {event.name} is within 30 minutes. Price gaps and wider spreads are possible.</div>}
      <ForexRisk />
      <div className={styles.tools}>
        <Calculator symbol={symbol} day={data?.day} />
        {now && <Clocks now={now} />}
        <section className="panel">
          <h2>Currency strength</h2>
          <div className="r3filters">
            <button aria-pressed={period === "day"} onClick={() => setPeriod("day")}>24h</button>
            <button aria-pressed={period === "week"} onClick={() => setPeriod("week")}>7d</button>
          </div>
          {selected && <>
            <small>Frankfurter daily reference · {selected.start} to {selected.date}. Geometric mean change against seven peers.</small>
            {selected.ranking.map(({ currency, change }, i) => (
              <div className={styles.row} key={currency}><span>{i + 1}. {currency}</span>
                <span>{change > 0 ? "+" : ""}{change.toFixed(3)}%</span></div>
            ))}
          </>}
          {(failed || (data && !selected)) ?
            <button onClick={() => reload(n => n + 1)}>Reference data unavailable · Retry</button>
            : !data && <p role="status">Loading daily changes…</p>}
        </section>
      </div>
    </>
  );
}
