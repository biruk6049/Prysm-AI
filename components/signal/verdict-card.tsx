"use client";
import { useEffect, useState } from "react";
import { Bell, BookOpen, TriangleAlert } from "lucide-react";
import { guard } from "../../lib/signal/guard";
import { SignalSchema, type Signal, type Verdict } from "../../lib/signal/schema";
import { SignalBadge } from "./signal-badge";
import { ForexRisk } from "../forex/risk";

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
function range(zone: Signal["entry_zone"]) {
  return zone ? `${fmt(zone.low)} – ${fmt(zone.high)}` : "—";
}

function Actions({ signal, hash }: { signal: Signal; hash: string }) {
  const [mode, setMode] = useState<"trade" | "alert">();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const entry = signal.entry_zone && (signal.entry_zone.low + signal.entry_zone.high) / 2;
  const canTrade = Boolean(entry && ["BUY", "SELL"].includes(signal.action));
  async function submit(form: FormData) {
    if (busy || !mode || (mode === "trade" && !canTrade)) return;
    setBusy(true);
    setStatus("");
    try {
      const trade = mode === "trade";
      const res = await fetch(trade ? "/api/signals" : "/api/alerts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(trade ? { hash, units: Number(form.get("units")) } : {
          action: "create", symbol: signal.symbol, condition: form.get("condition"),
          targetPrice: Number(form.get("price")),
        }),
      });
      const result = await res.json();
      if (!res.ok) { setStatus(result.error || "Could not save. Please retry."); return; }
      setStatus(trade ? `Paper trade recorded at ${fmt(result.entry)}.` : "Price alert saved.");
      setMode(undefined);
      window.dispatchEvent(new Event("prysm:signals"));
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
          <Bell size={16} aria-hidden /> Create alert
        </button>
      </div>
      {mode && (mode === "alert" || canTrade) && (
        <form className="verdictActions" key={mode} onSubmit={e => {
          e.preventDefault();
          void submit(new FormData(e.currentTarget));
        }}>
          {mode === "trade" ? (
            <label>Units at simulated midpoint {fmt(entry!)}
              <input required type="number" name="units" min="0.00000001" step="any" defaultValue="1" />
            </label>
          ) : (
            <>
              <label>Trigger
                <select name="condition" defaultValue={signal.action === "BUY" ? "below" : "above"}>
                  <option value="above">Price above</option><option value="below">Price below</option>
                </select>
              </label>
              <label>Price<input name="price" type="number" required min="0.00000001" step="any"
                defaultValue={signal.invalidation ?? ""} /></label>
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
          <div><dt>Invalidation</dt><dd>{s.invalidation == null ? "—" : fmt(s.invalidation)}</dd></div>
          <div><dt>Target zone</dt><dd>{range(s.target_zone)}</dd></div>
          <div><dt>Risk : Reward</dt><dd>{s.risk_reward == null ? "—" : `1 : ${s.risk_reward}`}</dd></div>
        </dl>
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
