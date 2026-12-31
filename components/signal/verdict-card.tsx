"use client";
import { useEffect, useState } from "react";
import { Bell, BookOpen, TriangleAlert } from "lucide-react";
import { guard } from "../../lib/signal/guard";
import { SignalSchema, type Signal, type Verdict } from "../../lib/signal/schema";
import { SignalBadge } from "./signal-badge";
import { ForexRisk } from "../forex/risk";
import { fxPrice, isForex } from "../../lib/forex/pairs";
import { levelNames, signalLevel, type Level } from "../../lib/alert-rules";

export function SignalError({ message }: { message: string }) {
  return (
    <div className="signalError" role="alert">
      <TriangleAlert aria-hidden size={20} />
      <div><b>Analysis unavailable</b><p>{message}</p></div>
    </div>
  );
}

export function useSignalTime() {
  const [now, setNow] = useState<number>();
  useEffect(() => {
    const sync = () => setNow(Date.now());
    sync();
    const timer = setInterval(sync, 1000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  return now;
}

function fmt(price: number) {
  return price.toLocaleString("en-US", { maximumSignificantDigits: 9 });
}

function Actions({ signal, hash }: { signal: Signal; hash: string }) {
  const [mode, setMode] = useState<"trade" | "alert">();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [kind, setKind] = useState<Level["kind"]>("stop");
  const entry = signal.entry_zone && (signal.entry_zone.low + signal.entry_zone.high) / 2;
  const canTrade = Boolean(entry && ["BUY", "SELL"].includes(signal.action));
  const daily = isForex(signal.symbol) && !canTrade;
  const alertKind = daily ? "reference" : canTrade ? kind : "price";
  const level = alertKind === "reference" || alertKind === "price" ? null : signalLevel(signal, alertKind);
  async function submit(form: FormData) {
    if (busy || !mode || (mode === "trade" && !canTrade)) return;
    setBusy(true);
    setStatus("");
    try {
      const trade = mode === "trade";
      const res = await fetch(trade ? "/api/signals" : "/api/alerts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(trade ? { hash, units: Number(form.get("units")) } : level ? {
          action: "create", kind: level.kind, hash,
        } : {
          action: "create", kind: alertKind, symbol: signal.symbol, condition: form.get("condition"),
          targetPrice: Number(form.get("price")),
        }),
      });
      const result = await res.json();
      if (!res.ok) { setStatus(result.error || "Could not save. Please retry."); return; }
      setStatus(trade ? `Paper trade recorded at ${fmt(result.entry)}.` : `${levelNames[alertKind]} alert saved.`);
      setMode(undefined);
      window.dispatchEvent(new Event(trade ? "prysm:signals" : "prysm:alerts"));
    } catch { setStatus("Could not save. Please retry."); }
    finally { setBusy(false); }
  }
  return (
    <div>
      <div className="verdictActions">
        <button type="button" disabled={!canTrade || busy} onClick={() => { setMode("trade"); setStatus(""); }}>
          <BookOpen size={16} aria-hidden /> Add to paper trade
        </button>
        <button type="button" disabled={busy} onClick={() => { setMode("alert"); setStatus(""); }}>
          <Bell size={16} aria-hidden /> {daily ? "Daily reference alert" : "Create alert"}
        </button>
      </div>
      {mode && (mode === "alert" || canTrade) && (
        <form className="verdictActions" key={`${mode}-${canTrade}`} onSubmit={e => {
          e.preventDefault();
          void submit(new FormData(e.currentTarget));
        }}>
          {mode === "trade" ? (
            <label>Units at simulated midpoint {fmt(entry!)}
              <input required type="number" name="units" min="0.00000001" step="any" defaultValue="1" />
            </label>
          ) : (
            <>
              {canTrade && <label>Alert level
                <select value={kind} onChange={e => setKind(e.target.value as Level["kind"])}>
                  <option value="entry">Entry zone</option>
                  <option value="stop">Stop loss</option>
                  <option value="profit">Take profit</option>
                  <option value="price">Custom price</option>
                </select>
              </label>}
              {level ? <small>{level.upperPrice
                ? `Inside ${fmt(level.targetPrice)} – ${fmt(level.upperPrice)} until ${new Date(level.expires!).toLocaleTimeString()}. Refresh the analysis after expiry.`
                : `At or ${level.condition} ${fmt(level.targetPrice)}.`}</small> : <>
              <label>Trigger
                <select name="condition" defaultValue={signal.action === "BUY" ? "below" : "above"}>
                  <option value="above">Price above</option><option value="below">Price below</option>
                </select>
              </label>
              <label>Price<input name="price" type="number" required min="0.00000001" step="any"
                defaultValue={signal.invalidation ?? ""} /></label></>}
              <small>{daily && "Delayed daily data only. No live entry alerts. "}Checked about once a minute while the workspace is visible. A match is a reminder to review, never an order.</small>
            </>
          )}
          <button disabled={busy} type="submit">{busy ? "Saving…" : "Confirm"}</button>
          <button disabled={busy} type="button" onClick={() => setMode(undefined)}>Cancel</button>
        </form>
      )}
      {status && <p role="status">{status}</p>}
    </div>
  );
}

export function VerdictCard({ verdict, explanation }: { verdict: Verdict; explanation: string }) {
  const now = useSignalTime();
  const parsed = SignalSchema.safeParse(verdict.signal);
  if (!parsed.success) return <SignalError message="Invalid signal. Please run the analysis again." />;
  if (!now) return <p role="status">Checking quote age…</p>;
  const { signal: s, reason } = guard(parsed.data, now, verdict.reason);
  const price = (value: number) => isForex(s.symbol) ? fxPrice(s.symbol, value) : fmt(value);
  const range = (zone: Signal["entry_zone"]) => zone ? `${price(zone.low)} – ${price(zone.high)}` : "—";
  const age = Math.max(0, Math.floor((now - Date.parse(s.data_as_of)) / 1000));
  const ageText = age < 60 ? `${age}s ago` : age < 3600 ? `${Math.floor(age / 60)}m ago` :
    new Date(s.data_as_of).toLocaleString();
  return (
    <>
      <section className="verdict" data-action={s.action} aria-label={`${s.symbol} verdict`}>
        <div className="verdictRow">
          <b>{s.symbol} · {s.timeframe} · {s.market}</b>
          <time dateTime={s.data_as_of} title={s.data_as_of}>Data {ageText}</time>
        </div>
        <div className="verdictRow">
          <SignalBadge action={s.action} />
          <b>{reason || `Confidence ${s.confidence}%`}</b>
        </div>
        <dl>
          <div><dt>Entry zone</dt><dd>{range(s.entry_zone)}</dd></div>
          <div><dt>Stop loss · invalidation</dt><dd>{s.invalidation == null ? "—" : price(s.invalidation)}</dd></div>
          <div><dt>Take profit · target zone</dt><dd>{range(s.target_zone)}</dd></div>
          <div><dt>Risk : Reward</dt><dd>{s.risk_reward == null ? "—" : `1 : ${s.risk_reward}`}</dd></div>
        </dl>
        {s.entry_zone && <small>Hypothetical levels. Risk and reward use zone midpoints before costs. A stop can fill at a worse price.</small>}
        <p><b>Why: </b>{s.thesis}</p>
        <p><b>Against: </b>{s.counter_argument || "No opposing evidence provided."}</p>
        <details>
          <summary>Evidence ({s.evidence.length})</summary>
          <ul>{s.evidence.map((item, i) => <li key={i}>{item}</li>)}</ul>
          <small>SHA-256 · {verdict.hash}</small>
        </details>
        {s.market === "forex" && <ForexRisk firstOnly />}
        <Actions signal={s} hash={verdict.hash} />
        <small>Educational analysis. Not financial advice.</small>
      </section>
      <p style={{ whiteSpace: "pre-line" }}>
        {reason && !verdict.reason ? `${reason}. Run a new analysis to reassess this idea.` : explanation}
      </p>
    </>
  );
}
