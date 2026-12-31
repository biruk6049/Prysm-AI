"use client";
import { useState } from "react";
import type { Row } from "../../lib/market";
import { completedDaily, playbook, scanPatterns } from "../../lib/signal/patterns";
import { fxPrice, type Pair } from "../../lib/forex/pairs";
import { parseDailyCsv, practicePlan } from "../../lib/forex/practice";
import { ForexChart } from "./chart";
import styles from "./tools.module.css";

export function Patterns({ symbol, rows }: {symbol: Pair; rows?: Row[]}) {
  const [local, setLocal] = useState<Row[]>();
  const [error, setError] = useState("");
  const [busy, loading] = useState(false);
  const [name, select] = useState<keyof typeof playbook>("Three Black Crows");
  const candles = local ?? completedDaily(rows ?? [], Date.now());
  const matches = scanPatterns(candles);
  const fmt = (price: number) => fxPrice(symbol, price);
  async function inspect(file: File) {
    loading(true);
    setError("");
    setLocal(undefined);
    try {
      if (file.size > 512000) throw Error("Choose a CSV under 500 KB.");
      setLocal(parseDailyCsv(await file.text()));
    } catch (e) { setError(e instanceof Error ? e.message : "Could not read this CSV."); }
    finally { loading(false); }
  }
  return <section className={`panel ${styles.scanner}`} aria-label="Pattern scanner">
    <div className={styles.columns}>
      <div>
        <h2>Pattern scanner</h2>
        <small>{symbol} · Daily · {local ? "Local CSV" : candles.length ? "Provider candles" : "Awaiting candles"}</small>
        {!candles.length && <p>Daily reference rates lack highs and lows. Import your broker’s candles to check the last completed day.</p>}
        <label>Import {symbol} daily CSV
          <input type="file" accept=".csv,text/csv" disabled={busy} onChange={e => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void inspect(file);
          }} />
        </label>
        <small>Date,Open,High,Low,Close · YYYY-MM-DD · 8–5,000 completed days, oldest first. Check the pair before importing. Files stay on this device.</small>
        {error && <p role="alert">{error}</p>}
        {local && <button type="button" onClick={() => setLocal(undefined)}>Remove CSV</button>}
      </div>
      <div>
        <h2>Pattern guide</h2>
        <label>Formation
          <select value={name} onChange={e => select(e.target.value as keyof typeof playbook)}>
            {Object.keys(playbook).map(key => <option key={key}>{key}</option>)}
          </select>
        </label>
        <p>{playbook[name]}</p>
        <small>Look for a later close above the formation for a bullish reversal or below it for a bearish one. Check the next support or resistance. A failed breakout can reverse quickly.</small>
      </div>
    </div>
    {local && <ForexChart symbol={symbol} rows={local} candles days={30} />}
    {candles.length > 0 && <div aria-live="polite">
      <b>Through {candles.at(-1)![0]} · Historical study only</b>
      {!matches.length && <p>No qualifying pattern on the last day. Eight valid, consecutive market days are required.</p>}
      {matches.map(match => {
        const plan = practicePlan(symbol, match);
        return <div key={match.name}>
          <h3>{match.name} · {match.bias}</h3>
          <p>{match.description}</p>
          <small>Formation low {fmt(match.low)} · High {fmt(match.high)}</small>
          {plan && matches.length === 1 && <>
            <dl>
              <div><dt>{plan.direction} practice trigger</dt><dd>{fmt(plan.entry)}</dd></div>
              <div><dt>Stop loss</dt><dd>{fmt(plan.stop)}</dd></div>
              <div><dt>Take profit · 1R</dt><dd>{fmt(plan.first)}</dd></div>
              <div><dt>Take profit · 2R</dt><dd>{fmt(plan.second)}</dd></div>
            </dl>
            <small>Hypothetical breakout: one pip beyond the formation, stop one pip past the opposite end. R is the entry-to-stop distance. These examples exclude spread and slippage. No live entry signal.</small>
          </>}
        </div>;
      })}
    </div>}
  </section>;
}
