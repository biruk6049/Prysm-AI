"use client";
import { useEffect, useState, useMemo } from "react";
import {
  Search,
  Star,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  ArrowLeft,
  CandlestickChart,
  ChartSpline,
} from "lucide-react";
import { assets, names, cash, percent, crypto } from "../lib/market";
import { Price, Fresh } from "./price";
import { Coin } from "./coin";
import { Chart, Spark } from "./chart";
import { useFeed } from "./feed";
import { Reader } from "./reader";

type Item = [string, string, string];
const initial: Item[] = assets.map((s) => [
  s,
  names[s],
  crypto(s) ? s + "-USD" : s,
]);
let directory: Promise<Item[]> | undefined;
export function useList(enabled = true) {
  const [items, set] = useState(initial);
  useEffect(() => {
    if (enabled)
      (directory ??= fetch("/api/directory").then((r) => r.json()))
        .then(set)
        .catch(() => {
          directory = undefined;
        });
  }, [enabled]);
  return items;
}
export function findList(items: Item[], q: string, kind: string) {
  const term = q
    .toLowerCase()
    .trim()
    .replace(/\/usd$/, "-usd")
    .replace("/", ".");
  function rank([s, name, id]: Item) {
    return [s, id, id.split("-USD")[0]].some((x) => x.toLowerCase() === term)
      ? 0
      : s.toLowerCase().startsWith(term)
        ? 1
        : name.toLowerCase().startsWith(term)
          ? 2
          : 3;
  }
  const list = items.filter(
    ([s, n, id]) =>
      (!term || (s + " " + id + " " + n).toLowerCase().includes(term)) &&
      (kind === "Crypto" ? crypto(s) : kind === "Stocks" ? !crypto(s) : true),
  );
  return term ? list.sort((a, b) => rank(a) - rank(b)) : list;
}
type Props = {
  watch?: string[];
  toggle?: (s: string) => void;
  open?: (s: string) => void;
  only?: boolean;
  teaser?: boolean;
};
export function Explorer({
  watch = [],
  toggle,
  open,
  only = false,
  teaser = false,
}: Props) {
  const list = useList(),
    [q, search] = useState(""),
    [kind, filter] = useState(only ? "Watchlist" : "All"),
    [page, move] = useState(0),
    [sort, order] = useState(0);
  const limit = teaser ? 5 : 10;
  const results = useMemo(() => {
    const found = findList(list, q, kind).filter(
      ([s]) => kind !== "Watchlist" || watch.includes(s),
    );
    return Math.abs(sort) === 1
      ? found.sort((a, b) => sort * a[0].localeCompare(b[0]))
      : found;
  }, [list, q, kind, watch, sort]);
  const offset =
    Math.min(page, Math.max(0, Math.ceil(results.length / limit) - 1)) * limit;
  const shown = results.slice(offset, offset + limit);
  const { feed, error, retry } = useFeed(
    shown.map((r) => r[0]).join(",") || "-",
    true,
  );
  function value(s: string) {
    const v = feed?.quotes[s];
    return (
      (Math.abs(sort) === 2
        ? v?.price
        : Math.abs(sort) === 3
          ? v?.change
          : v?.volume) ?? 0
    );
  }
  const rows = shown.filter(([s]) =>
    kind === "Gainers"
      ? (feed?.quotes[s]?.change ?? 0) > 0
      : kind === "Losers"
        ? (feed?.quotes[s]?.change ?? 0) < 0
        : true,
  );
  if (Math.abs(sort) > 1)
    rows.sort((a, b) => sort * (value(a[0]) - value(b[0])));
  return (
    <section className="r3explore panel">
      <div className="r3search">
        <Search size={18} />
        <input
          aria-label="Search markets"
          placeholder="Search by name or ticker"
          type="search"
          value={q}
          onChange={(e) => {
            search(e.target.value);
            move(0);
          }}
        />
        <small>
          {list.length > 16
            ? list.length.toLocaleString("en-US") + " assets"
            : "Core assets"}
        </small>
      </div>
      {!only && (
        <div className="r3filters">
          {[
            "All",
            "Crypto",
            "Stocks",
            ...(!teaser ? ["Watchlist", "Gainers", "Losers"] : []),
          ].map((t) => (
            <button
              aria-pressed={t === kind}
              key={t}
              onClick={() => {
                filter(t);
                move(0);
              }}
            >
              {t}
            </button>
          ))}
          {!teaser && <small>Forex · Coming soon</small>}
        </div>
      )}
      <div className="r3row r3thead">
        <span>#</span>
        {["Asset", "Price", "Change", "Volume"].map((v, i) => (
          <button
            key={v}
            onClick={() => order(sort === i + 1 ? -(i + 1) : i + 1)}
          >
            {v}
            <ChevronsUpDown size={12} />
          </button>
        ))}
        <span>30 bars</span>
      </div>
      {rows.map(([s, n, id]) => {
        const quote = feed?.quotes[s],
          history = feed?.history[s]?.slice(-30),
          active = watch.includes(s);
        return (
          <div className="r3row" key={s}>
            <small>{results.findIndex((a) => a[0] === s) + 1}</small>
            <a
              href={"/app/markets/" + (s.endsWith(".US") ? s : id)}
              onClick={(e) => {
                if (open && !e.ctrlKey && !e.metaKey) {
                  e.preventDefault();
                  open(s);
                }
              }}
              className="r3ticker"
            >
              <Coin s={s} />
              <div>
                <b>{id}</b>
                <small>{n}</small>
              </div>
            </a>
            <div>
              <Fresh q={quote} />
              {quote ? (
                <Price q={quote} />
              ) : feed || error ? (
                "Unavailable"
              ) : (
                "…"
              )}
            </div>
            <div className={quote ? (quote.change >= 0 ? "up" : "down") : ""}>
              {quote ? percent(quote.change) : "—"}
            </div>
            <div>
              {quote?.volume
                ? Intl.NumberFormat("en", { notation: "compact" }).format(
                    quote.volume,
                  )
                : "—"}
            </div>
            <div>
              {history?.length ? (
                <Spark
                  values={history.map((r) => r[4])}
                  positive={history.at(-1)![4] >= history[0][4]}
                />
              ) : (
                "—"
              )}
            </div>
            {toggle && (
              <button
                className={"icon " + (active ? "up" : "")}
                aria-label={(active ? "Remove " : "Add ") + id}
                onClick={() => toggle(s)}
              >
                <Star size={17} fill={active ? "currentColor" : "none"} />
              </button>
            )}
          </div>
        );
      })}
      {!rows.length && (
        <p className="r3note">
          {!results.length
            ? "No matching assets."
            : !feed && !error
              ? "Checking quotes…"
              : "No matches on this page."}
        </p>
      )}
      {error && <button onClick={retry}>Data unavailable · Retry</button>}
      <div className="r3foot">
        <small>
          {results.length
            ? offset +
              1 +
              "–" +
              (offset + shown.length) +
              " of " +
              results.length.toLocaleString("en-US")
            : "0 results"}
        </small>
        <button
          className="icon"
          aria-label="Previous page"
          disabled={offset === 0}
          onClick={() => move(offset / limit - 1)}
        >
          <ChevronLeft />
        </button>
        <button
          className="icon"
          aria-label="Next page"
          disabled={offset + limit >= results.length}
          onClick={() => move(offset / limit + 1)}
        >
          <ChevronRight />
        </button>
      </div>
      {!teaser && (
        <small>
          Price, volume and change use this page’s quotes. Movers are filtered
          within the page. Crypto uses 24 hours on Coinbase. Stocks use the
          latest session.
        </small>
      )}
    </section>
  );
}
export function InstrumentView({
  symbol,
  back,
  watch,
  toggle,
  owner,
}: {
  symbol: string;
  back: () => void;
  watch: string[];
  toggle: (s: string) => void;
  owner: string;
}) {
  const list = useList(),
    item =
      list.find((a) => a[0] === symbol) || list.find((a) => a[2] === symbol),
    s = item?.[0] || "",
    { feed, error, retry } = useFeed(s || "-", true);
  const [days, set] = useState(90),
    [candles, draw] = useState(false),
    v = feed?.quotes[s],
    rows = feed?.history[s]?.slice(-days),
    c = rows?.at(-1);
  const active = watch.includes(s);
  return (
    <div className="r3detail">
      <button className="row" onClick={back}>
        <ArrowLeft size={16} /> Markets
      </button>
      {!item ? (
        <p>
          {list.length > 16
            ? "Asset unavailable or delisted."
            : "Checking directory…"}
        </p>
      ) : (
        <>
          <div className="panel r3graph">
            <div className="row between">
              <div className="row asset">
                <Coin s={s} />
                <div>
                  {item[1]}
                  <small>{item[2]} · USD</small>
                </div>
              </div>
              <button
                className="icon"
                aria-label={
                  active ? "Remove from watchlist" : "Add to watchlist"
                }
                onClick={() => toggle(s)}
              >
                <Star fill={active ? "var(--lime)" : "none"} />
              </button>
            </div>
            <div className="r3quote">
              {v ? (
                <>
                  <Price q={v} />{" "}
                  <span className={v.change >= 0 ? "up" : "down"}>
                    {percent(v.change)}
                  </span>
                </>
              ) : feed || error ? (
                "Quote unavailable"
              ) : (
                "Loading quote…"
              )}
            </div>
            <small>
              <Fresh q={v} />
              {v
                ? [v.provider, v.time, v.status].join(" · ")
                : "Checking providers"}
            </small>
            <div className="r3filters">
              {[7, 30, 90, 180].map((n) => (
                <button
                  key={n}
                  aria-pressed={n === days}
                  onClick={() => set(n)}
                >
                  {n} bars
                </button>
              ))}
              <button
                aria-label="Toggle candles"
                onClick={() => draw(!candles)}
              >
                {candles ? (
                  <ChartSpline size={17} />
                ) : (
                  <CandlestickChart size={17} />
                )}
              </button>
            </div>
            {rows?.length && c ? (
              <>
                <Chart rows={rows} candles={candles} volume />
                <small>
                  {crypto(s) ? "Coinbase" : "Stock Analysis"} · {c[0]} · Daily
                  high {cash(c[2])} · Low {cash(c[3])} · Volume{" "}
                  {c[5].toLocaleString("en-US")}
                </small>
              </>
            ) : (
              <button onClick={retry}>
                {feed || error ? "Chart unavailable · Retry" : "Loading chart…"}
              </button>
            )}
          </div>
          <Reader s={s} owner={owner} />
        </>
      )}
    </div>
  );
}
