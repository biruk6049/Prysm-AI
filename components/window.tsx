"use client";
import { useState, useEffect } from "react";
import {
  Layers3,
  ArrowUpRight,
  ChevronDown,
  ChartSpline,
  CandlestickChart,
  Activity,
  ChartNoAxesColumn,
  ScanLine,
  Radio,
} from "lucide-react";
import { Chart } from "./chart";
import { Coin } from "./coin";
import { useFeed } from "./feed";
import { cash, percent, names, crypto, date, source } from "../lib/market";
import { Price, Fresh } from "./price";
const symbols = ["BTC", "ETH", "SOL", "NVDA", "AAPL", "TSLA", "MSFT", "XRP"];
export function WindowFrame({
  compact = false,
  tape = false,
}: {
  compact?: boolean;
  tape?: boolean;
}) {
  const [s, set] = useState("BTC"),
    [period, range] = useState(90),
    [candles, draw] = useState(false),
    [open, menu] = useState(false);
  const { feed, error, retry } = useFeed(tape ? symbols.join(",") : s, true);
  const q = feed?.quotes[s],
    history = feed?.history[s],
    rows = history?.filter(
      (v) =>
        Date.parse(v[0]) > Date.parse(history.at(-1)![0]) - period * 86400000,
    ),
    v = rows?.at(-1),
    first = rows?.[0],
    high = rows ? Math.max(...rows.map((a) => a[2]), q?.price ?? 0) : 0,
    low = rows ? Math.min(...rows.map((a) => a[3]), q?.price ?? Infinity) : 0;
  const latest = q?.price || v?.[4],
    delta =
      q?.change ??
      (v && rows && rows.length > 1
        ? 100 * (v[4] / rows.at(-2)![4] - 1)
        : undefined);
  if (v && q && crypto(s) && q.time.startsWith(v[0]))
    rows![rows!.length - 1] = [
      v[0],
      v[1],
      Math.max(v[2], q.price),
      Math.min(v[3], q.price),
      q.price,
      v[5],
    ];
  const change = first && latest ? (latest / first[4] - 1) * 100 : undefined;
  return (
    <>
      <div className={"r3frame" + (compact ? " r3compact" : "")}>
        <div className="r3glass">
          <div className="r3left">
            <div className="r3top">
              <div
                className="r3choice"
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) menu(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") menu(false);
                }}
              >
                <button
                  title="Select market asset"
                  aria-expanded={open}
                  onClick={() => menu(!open)}
                >
                  <Coin s={s} />
                  {names[s]}{" "}
                  <small>
                    {s}
                    {crypto(s) ? " / USD" : ""}
                  </small>
                  <ChevronDown size={15} />
                </button>
                {open && (
                  <div className="flyout">
                    {symbols.map((t) => (
                      <button
                        key={t}
                        onClick={() => {
                          set(t);
                          menu(false);
                        }}
                      >
                        <Coin s={t} />
                        {names[t]}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="r3interval">
                {[7, 30, 90, 180].map((n, i) => (
                  <button
                    key={n}
                    aria-pressed={period === n}
                    onClick={() => range(n)}
                  >
                    {["1W", "1M", "3M", "6M"][i]}
                  </button>
                ))}
                <button
                  aria-label="Switch chart style"
                  onClick={() => draw(!candles)}
                >
                  {candles ? (
                    <ChartSpline size={17} />
                  ) : (
                    <CandlestickChart size={17} />
                  )}
                </button>
              </div>
            </div>
            <div className="r3quote">
              {q ? (
                <Price q={q} />
              ) : latest ? (
                cash(latest)
              ) : error ? (
                "Unavailable"
              ) : (
                "…"
              )}
              {delta !== undefined && (
                <span className={delta >= 0 ? "up" : "down"}>
                  {percent(delta)}
                </span>
              )}
              <small>
                {q
                  ? q.status
                  : v
                    ? "Daily close"
                    : error || feed
                      ? "Unavailable"
                      : "Checking…"}
              </small>
            </div>
            {rows?.length ? (
              <>
                <Chart rows={rows} candles={candles} volume brand />
                <small>{source(s)} · As of {rows.at(-1)![0]}</small>
              </>
            ) : (
              <div className="r3loading">
                {error || feed ? "Chart unavailable" : "Loading chart…"}
              </div>
            )}
          </div>
          <div className="r3ledger">
            <div className="r3top">
              <strong>
                <Layers3 size={19} />
                Reasoning Ledger
              </strong>
              <small>
                <Fresh q={q} />
                {q
                  ? q.status === "24h" && Date.now() - q.checked < 5000
                    ? "Live"
                    : "Quote"
                  : v
                    ? "Daily close"
                    : error || feed
                      ? "Unavailable"
                      : "Loading"}
              </small>
            </div>
            {change !== undefined && v && first ? (
              <>
                <h2>
                  {names[s]} is {Math.abs(change).toFixed(2)}%{" "}
                  {change >= 0 ? "above" : "below"} its {date(first[0], false)}{" "}
                  close.
                </h2>
                <div className="r3evidence">
                  <Activity />
                  Price range{" "}
                  <b>
                    {cash(low)} – {cash(high)}
                  </b>
                </div>
                <div className="r3evidence">
                  <ChartNoAxesColumn />
                  Daily volume
                  <b>
                    {Intl.NumberFormat("en-US", {
                      notation: "compact",
                      maximumFractionDigits: 2,
                    }).format(v[5])}{" "}
                    {crypto(s) ? s : "shares"}
                  </b>
                </div>
                <div className="r3evidence">
                  <Radio />
                  Source
                  <b>
                    {q?.provider || (crypto(s) ? "Coinbase" : "Stock Analysis")}
                  </b>
                </div>
                <small>
                  {q?.time || v[0]} ·{" "}
                  {crypto(s) ? "Coinbase" : "Stock Analysis"} chart
                </small>
              </>
            ) : (
              <p>
                {error || feed
                  ? "No chart figures available."
                  : "Checking the market source…"}
              </p>
            )}
            {error || (feed && (!q || !rows?.length)) ? (
              <button onClick={retry}>Retry market data</button>
            ) : (
              <a href={"/app/markets/" + s + (crypto(s) ? "-USD" : "")}>
                Explore {s} <ArrowUpRight size={15} />
              </a>
            )}
          </div>
        </div>
      </div>
      {tape && (
        <div className="r3tape">
          <div>
            {[0, 1].map((i) => (
              <div key={i} aria-hidden={!!i}>
                {symbols.map((s) => {
                  const t = feed?.quotes[s];
                  return (
                    <a
                      key={s}
                      href={"/app/markets/" + s + (crypto(s) ? "-USD" : "")}
                      tabIndex={i ? -1 : 0}
                    >
                      <Coin s={s} />
                      <b>{s}</b>
                      {t ? (
                        <>
                          <Price q={t} />
                          <span className={t.change >= 0 ? "up" : "down"}>
                            {percent(t.change)}
                          </span>
                        </>
                      ) : error || feed ? (
                        "Unavailable"
                      ) : (
                        "—"
                      )}
                      <Fresh q={t} />
                    </a>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
export function AuthScene() {
  const [n, set] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => set((t) => (t + 1) % 3), 6500);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="r3scene">
      <div className="r3kicker">
        <ScanLine size={16} /> INSIDE PRYSM
      </div>
      <h2 key={n}>
        {
          [
            "Every price has a story.",
            "Trace the evidence.",
            "See through every trade.",
          ][n]
        }
      </h2>
      <WindowFrame compact />
    </div>
  );
}
