"use client";
import { useEffect, useState } from "react";
import { guard } from "../../lib/signal/guard";
import type { Verdict } from "../../lib/signal/schema";
import { SignalBadge } from "./signal-badge";
import { useSignalTime } from "./verdict-card";

type Log = {
  rows: (Verdict & { created: string })[];
  trades: { signal_hash: string; units: number; entry: number }[];
};

export function useSignals(enabled = true) {
  const [log, setLog] = useState<Log>();
  const [status, setStatus] = useState("Loading signal history…");
  useEffect(() => {
    if (!enabled) return;
    let request: AbortController;
    async function load() {
      request?.abort();
      const ctrl = request = new AbortController();
      try {
        const res = await fetch("/api/signals", { cache: "no-store", signal: ctrl.signal });
        if (res.status === 401) { setLog(undefined); setStatus("Sign in to see your private signals."); return; }
        if (!res.ok) throw Error();
        setLog(await res.json());
        setStatus("");
      } catch {
        if (!ctrl.signal.aborted) setStatus("Signal history unavailable.");
      }
    }
    void load();
    window.addEventListener("prysm:signals", load);
    return () => {
      request.abort();
      window.removeEventListener("prysm:signals", load);
    };
  }, [enabled]);
  return { log, status };
}

export function LatestSignal({ log, symbol }: { log?: Log; symbol: string }) {
  const row = log?.rows.find(r => r.signal.symbol === symbol);
  return row ? <CurrentBadge row={row} /> : null;
}
function CurrentBadge({ row }: { row: Verdict }) {
  const now = useSignalTime();
  if (!now) return null;
  const { signal, reason } = guard(row.signal, now, row.reason);
  return <span title={reason || signal.thesis}><SignalBadge size="sm" action={signal.action} /></span>;
}

export function SignalLog({ log, status }: ReturnType<typeof useSignals>) {
  const now = useSignalTime();
  return (
    <section className="panel signalLog">
      <h2>My signal log</h2>
      <p>Private to you. Badges reflect current data freshness. Original records stay locked.</p>
      {status ? <p role="status">{status}</p> : !log?.rows.length ?
        <a href="/app/analyst">Ask the analyst for your first verdict →</a> : null}
      {now && log?.rows.map(row => {
        const { signal, reason } = guard(row.signal, now, row.reason);
        const trade = log.trades.find(t => t.signal_hash === row.hash);
        return (
          <details key={row.hash}>
            <summary>
              <SignalBadge size="sm" action={signal.action} />
              <b>{signal.symbol} · {signal.timeframe}</b>
              <span>{reason || `Confidence ${signal.confidence}%`}</span>
              <small>{new Date(row.created).toLocaleString()}</small>
            </summary>
            <p>{signal.thesis}</p>
            <p>Stop loss: {signal.invalidation ?? "—"} · Take profit: {signal.target_zone
              ? `${signal.target_zone.low} – ${signal.target_zone.high}` : "—"}</p>
            <p>Against: {signal.counter_argument}</p>
            {trade && <p>Paper trade: {trade.units} units at {trade.entry}</p>}
            <small>SHA-256 · {row.hash}</small>
          </details>
        );
      })}
      <small>Educational analysis. Not financial advice.</small>
    </section>
  );
}
