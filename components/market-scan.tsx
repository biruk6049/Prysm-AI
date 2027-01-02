import { ArrowUpRight, ChevronDown, Crosshair } from "lucide-react";
import type { Scan } from "../lib/ai/scan";
import { percent } from "../lib/market";
import { ForexRisk } from "./forex/risk";

export function MarketScan({ scan, inspect }: { scan: Scan; inspect?: (symbol: string) => void }) {
  const { rows, focus } = scan;
  const groups = [...new Set(rows.map(r => r.group))];
  const lead = rows.find(r => r.symbol === focus);
  return (
    <div className="marketScan">
      <div className="scanHeading">
        <strong><Crosshair size={16} />{lead ? `Watch ${lead.symbol} · ${lead.outlook}` : "Market outlook"}</strong>
        <small>{scan.model ? "AI" : "Technical screen"} · {new Date(scan.at).toLocaleString()}</small>
      </div>
      {groups.map(group => {
        const items = rows.filter(r => r.group === group);
        const bullish = items.filter(r => r.outlook === "Bullish").length;
        const bearish = items.filter(r => r.outlook === "Bearish").length;
        const waiting = items.filter(r => r.outlook === "Wait").length;
        return (
          <details key={group} open={rows.length <= 6 || lead?.group === group || groups.length === 1}>
            <summary>
              <b>{group} <small>{items.length}</small></b>
              <span>
                {bullish > 0 && <span className="up">{bullish} bullish</span>}
                {bearish > 0 && <span className="down">{bearish} bearish</span>}
                {!bullish && !bearish && (waiting === items.length ? "Wait" : "Neutral")}
              </span>
              <ChevronDown size={16} />
            </summary>
            {items.map(r => (
              <button key={r.symbol} type="button" className="scanItem" data-lead={r.symbol === focus}
                disabled={!inspect} onClick={() => inspect?.(r.symbol)}
                title={`Ask for a detailed ${r.symbol} verdict`}>
                <b>{r.symbol}</b>
                <span>{r.price} {r.change != null && <span className={r.change < 0 ? "down" : "up"}>{percent(r.change)}</span>}</span>
                <strong data-outlook={r.outlook}>{r.outlook}</strong>
                <ArrowUpRight size={15} />
                <span className="scanReason">{r.reason}</span>
                {r.source && <small>{r.source}</small>}
              </button>
            ))}
          </details>
        );
      })}
      <small>Next session · {inspect && "Select a row for a fresh verdict. "}Quotes use each source’s time window.</small>
      {(groups.includes("Forex") || groups.includes("Metals")) && <ForexRisk firstOnly />}
    </div>
  );
}
