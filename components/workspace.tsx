"use client";
import { BadgeCheck } from "lucide-react";
import { useEffect, useState, useRef, ReactNode } from "react";
import {
  LayoutDashboard,
  ChartCandlestick,
  Star,
  BookOpen,
  Bookmark,
  NotebookPen,
  Settings,
  CircleHelp,
  Search,
  PanelLeft,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  CalendarDays,
  Bell,
  ArrowUpRight,
  ArrowDownRight,
  Plus,
  ArrowRight,
  ChartNoAxesColumn,
  ChartSpline,
  Maximize2,
  Minimize2,
  History,
  Sparkles,
  X,
  Menu,
  Check,
  Download,
  Trash2,
  Info,
  Layers3,
} from "lucide-react";
import {
  assets,
  crypto,
  date,
  cash,
  percent,
  research,
  series,
  stats,
  source,
  windowData,
  names,
  periods,
  minDate,
  maxDate,
  start,
  Data,
  Entry,
} from "../lib/market";
import { Theme } from "./theme";
import { useFeed } from "./feed";
import type { User } from "@supabase/supabase-js";
import { Prism, useRecords } from "./snapshot";
import { Explorer, InstrumentView, findList, useList } from "./explorer";
import { Reader } from "./reader";

import { Chart, Spark } from "./chart";

const pages = [
  "Dashboard",
  "Markets",
  "Watchlist",
  "Reasoning Ledger",
  "Saved insights",
  "Notebook",
  "Prysm Analyst",
  "Settings",
  "Help",
];
const icons = [
  LayoutDashboard,
  ChartCandlestick,
  Star,
  BookOpen,
  Bookmark,
  NotebookPen,
  Sparkles,
  Settings,
  CircleHelp,
];
const routes = [
  "",
  "markets",
  "watchlist",
  "ledger",
  "saved",
  "notebook",
  "analyst",
  "settings",
  "help",
];
import { Coin } from "./coin";
function Icon({
  title,
  onClick,
  children,
  active = false,
}: {
  title: string;
  onClick: () => void;
  children: ReactNode;
  active?: boolean;
}) {
  return (
    <button
      aria-label={title}
      title={title}
      className={"icon " + (active ? "on" : "")}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
function Modal({
  name,
  close,
  children,
  wide = false,
}: {
  name: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    el.querySelector<HTMLInputElement>(
      'input[aria-label="Search assets"]',
    )?.focus();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className={wide ? "wide" : ""}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
      aria-label={name}
    >
      <div className="inside">
        {name && (
          <div className="row between">
            <h2>{name}</h2>
            <Icon title="Close" onClick={close}>
              <X />
            </Icon>
          </div>
        )}
        {children}
      </div>
    </dialog>
  );
}
type Note = { id: number; title: string; text: string; s: string; day: string };
type Message = {
  q: string;
  a: string;
  ai?: boolean;
  citation?: string;
  facts?: string;
  s?: string;
  day?: string;
};
const defaults = {
  compact: false,
  thread: [] as Message[],
  watch: assets.slice(0, 6),
  saved: [] as string[],
  notes: [] as Note[],
  day: start,
  s: "BTC",
  volume: true,
  name: "Member",
  read: false,
  period: "1M",
};
const blank = { id: 0, title: "", text: "", s: "BTC", day: start };
export default function Workspace({
  plan,
  data,
  user,
}: {
  data: Data;
  plan: string;
  user: Pick<User, "id" | "email" | "user_metadata">;
}) {
  const [mode, setMode] = useState("live");
  const [usage, showUsage] = useState<{ count: number; max: number }>();

  const [sync, status] = useState("Connecting…");
  const revision = useRef(0),
    pending = useRef(Promise.resolve()),
    lastSaved = useRef("");

  const [pStart] = useState({
    ...defaults,
    name:
      typeof user?.user_metadata?.display_name === "string" &&
      user.user_metadata.display_name.trim()
        ? user.user_metadata.display_name.slice(0, 36)
        : "Member",
  });
  const [p, setP] = useState(pStart),
    [ready, setReady] = useState(false);
  const { watch, saved, notes, day, s, volume, name, period } = p;
  function update(v: Partial<typeof p>) {
    setP((prev) => ({ ...prev, ...v }));
  }
  const [page, setPage] = useState(0),
    [modal, show] = useState(""),
    [query, search] = useState(""),
    [category, filter] = useState("All");
  const live = mode === "live" && [0, 1, 2, 6].includes(page);
  const [collapsed, collapse] = useState(false),
    [drawer, menu] = useState(false),
    [candles, candle] = useState(false);
  const [entry, read] = useState<Entry | null>(null),
    [draft, write] = useState(blank),
    [draftDate, pick] = useState(day);
  const [detail, showDetail] = useState(""),
    [kind, setKind] = useState("All");
  const directory = useList(!!modal || page === 1 || page === 2);
  const expanded = live || modal === "search";
  const hits = expanded ? findList(directory, query, kind).slice(0, 30) : [];
  const {
    feed,
    error: feedError,
    retry,
  } = useFeed(
    !live || page !== 0
      ? "-"
      : [...new Set([s, ...watch.slice(0, 6)])].join(","),
  );
  const { archive } = useRecords(!!feed);
  function openMarket(symbol: string) {
    go(1);
    setMode("live");
    showDetail(symbol);
    const name = directory.find((a) => a[0] === symbol)?.[2] || symbol;
    history.replaceState(
      {},
      "",
      "/app" + "/markets/" + (symbol.endsWith(".US") ? symbol : name),
    );
  }
  const [toast, notify] = useState(""),
    [profile, rename] = useState(name);

  function close() {
    show("");
    setKind("All");
    search("");
    read(null);
  }
  function open(m: string) {
    close();
    menu(false);
    show(m);
  }
  function go(i: number) {
    close();
    menu(false);
    setPage(i);
    showDetail("");
    filter("All");
    window.scrollTo(0, 0);
    if (location.protocol !== "file:")
      history.pushState({}, "", "/app" + (i ? "/" + routes[i] : ""));
  }
  useEffect(() => {
    const route = () => {
      filter("All");
      const part = location.pathname.split("/")[2] || "";
      showDetail(
        part === "markets" ? location.pathname.split("/")[3] || "" : "",
      );
      setPage(Math.max(0, routes.indexOf(part)));
      close();
      menu(false);
    };
    route();
    const url = new URL(location.href);
    const symbol = url.searchParams.get("asset");
    if (url.searchParams.get("mode") === "replay") setMode("replay");
    let stopped = false;
    async function restore() {
      try {
        const result = await fetch("/api/workspace");
        const row = await result.json();
        if (result.status === 401) {
          location.replace("/login");
          return;
        }
        if (!result.ok) throw Error();
        if (!row.revision) {
          location.replace(
            "/onboarding?next=" +
              encodeURIComponent(location.pathname + location.search),
          );
          return;
        }
        if (stopped) return;
        revision.current = row?.revision || 0;
        const state = row?.state || {};
        status("Workspace synced");

        const value = { ...pStart, ...state };
        if (
          !assets.includes(value.s) ||
          !Array.isArray(value.watch) ||
          !Array.isArray(value.saved) ||
          !Array.isArray(value.notes) ||
          !value.name?.trim() ||
          !(value.day >= minDate && value.day <= maxDate)
        )
          throw Error();
        lastSaved.current = JSON.stringify(value);
        if (symbol && assets.includes(symbol)) value.s = symbol;
        setP(value);

        rename(value.name);
        setReady(true);
      } catch {
        if (!stopped) {
          status("Offline · changes are temporary");
          notify("Workspace unavailable. Reload to reconnect.");
        }
      }
    }
    restore();
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        open("search");
      }
      if (e.key === "Escape") menu(false);
    };
    window.addEventListener("popstate", route);
    window.addEventListener("keydown", key);
    return () => {
      stopped = true;
      window.removeEventListener("popstate", route);
      window.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    if (!ready || lastSaved.current === JSON.stringify(p)) return;
    lastSaved.current = JSON.stringify(p);
    status("Saving…");
    pending.current = pending.current
      .then(async () => {
        const result = await fetch("/api/workspace", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            owner: user.id,
            state: p,
            revision: revision.current,
          }),
        });
        if (!result.ok) throw Error();
        revision.current = (await result.json()).revision;
        status("Workspace synced");
      })
      .catch(() => {
        status("Sync failed · reload before editing");
        notify("Sync failed. Export your data in Settings before reloading.");
      });
  }, [p, ready, user]);
  useEffect(() => {
    const timer = setTimeout(() => notify(""), 2800);
    return () => clearTimeout(timer);
  }, [toast]);
  function toggle(key: "saved" | "watch", value: string) {
    const exists = p[key].includes(value);
    update({
      [key]: exists ? p[key].filter((v) => v !== value) : [...p[key], value],
    });
    notify(
      key === "saved"
        ? exists
          ? "Insight removed"
          : "Insight saved"
        : exists
          ? "Removed from watchlist"
          : "Added to watchlist",
    );
  }
  function select(sym: string) {
    update({ s: sym });
    go(0);
  }
  function edit(
    n?: Note,
    sym = s,
    end = mode === "live" ? new Date().toISOString().slice(0, 10) : day,
  ) {
    write(n || { ...blank, s: sym, day: end });
    open("note");
  }
  const active = stats(series(data, s, day));
  const ticker = live ? feed?.quotes[s] : undefined;
  const fresh = feed?.history[s];
  const intra =
    live && crypto(s) && periods[period] <= 30
      ? feed?.history[s + "6"]
      : undefined;
  const rows = intra
    ? intra.slice(-(periods[period] * 4 + 1))
    : live && fresh
      ? windowData({ [s]: fresh }, s, fresh.at(-1)![0], period)
      : windowData(data, s, day, period);
  if (ticker && crypto(s) && rows.length && fresh) {
    const last = rows.at(-1)!;
    if (last[0].slice(0, 10) === ticker.time.slice(0, 10))
      rows[rows.length - 1] = [
        last[0],
        last[1],
        Math.max(last[2], ticker.price),
        Math.min(last[3], ticker.price),
        ticker.price,
        last[5],
      ];
  }
  const shown = ticker?.price ?? active.c;
  const diff = shown - rows[0][4],
    gain = (diff / rows[0][4]) * 100;
  const match = (v: string) =>
    v.toLowerCase().includes(query.trim().toLowerCase());
  const matches = assets.filter((v) => match(v + " " + names[v]));
  const list = (
    page === 2 ? watch.filter((v) => assets.includes(v)) : matches
  ).filter((v) =>
    page === 2
      ? match(v + " " + names[v])
      : category === "All" || (category === "Crypto") === crypto(v),
  );
  const reports =
    page === 4
      ? saved.map((id) => {
          const [v, d] = id.split(":");
          return research(data, v, d);
        })
      : (page === 0
          ? [
              ...new Set([
                s,
                ...watch.filter((v) => assets.includes(v)),
                ...assets,
              ]),
            ].slice(0, 3)
          : list
        ).map((v) => research(data, v, day));
  function nav(i: number) {
    const I = icons[i];
    return (
      <button
        key={i}
        onClick={() => go(i)}
        title={pages[i]}
        aria-current={page === i ? "page" : undefined}
        className={"navitem " + (page === i ? "active" : "")}
      >
        <I />
        <span>{pages[i]}</span>
      </button>
    );
  }
  const sessions = data[s].filter((r) => r[0] >= minDate && r[0] <= maxDate);
  const prev = sessions.findLast((r) => r[0] < active.day),
    next = sessions.find((r) => r[0] > day);
  const move = (delta: number) => {
    const target = delta < 0 ? prev : next;
    if (target) update({ day: target[0] });
  };
  const latest = archive?.rows.find((v) => JSON.parse(v.body).s === s);
  const datePicker = (
    <div className="datecontrol row">
      <button
        className="datebtn row"
        onClick={() => {
          pick(day);
          open("date");
        }}
      >
        <CalendarDays />
        {date(day)}
        <ChevronDown size={15} />
      </button>
      <Icon title="Previous day" onClick={() => move(-1)}>
        <ChevronLeft />
      </Icon>
      <Icon title="Next day" onClick={() => move(1)}>
        <ChevronRight />
      </Icon>
    </div>
  );
  function line(v: string, mini = false) {
    if (!assets.includes(v))
      return live ? (
        <div className="marketrow mini" key={v}>
          <button className="ticker" onClick={() => openMarket(v)}>
            <Coin s={v} />
            {v}
          </button>
          <span>{feed?.quotes[v] ? cash(feed.quotes[v].price) : "—"}</span>
          <span>{feed?.quotes[v] ? percent(feed.quotes[v].change) : "—"}</span>
        </div>
      ) : null;
    const a = series(data, v, day),
      m = stats(a),
      points = windowData(data, v, day, "1W");
    const current = feed?.quotes[v];
    if (live && current) {
      m.c = current.price;
      m.change = current.change;
    }
    const chart = live
      ? (feed?.history[v]?.slice(-26) ?? [])
      : points.length > 45
        ? points.filter(
            (_, i) =>
              i % Math.ceil(points.length / 42) === 0 ||
              i === points.length - 1,
          )
        : points.length < 12
          ? a.slice(-20)
          : points;
    return (
      <div key={v} className={"marketrow " + (mini ? "mini" : "")}>
        <button
          className="ticker"
          onClick={() => select(v)}
          title={
            live
              ? current
                ? current.provider +
                  " · " +
                  current.time +
                  " · " +
                  current.status
                : "Quote unavailable"
              : source(v) + " · " + date(m.day) + " · Daily change"
          }
        >
          <span className="row identity">
            <Coin s={v} />
            <span>
              <b>{v}</b>
              <small>{names[v]}</small>
            </span>
          </span>
          {!mini && (
            <small className="markettype">
              {crypto(v) ? "Crypto" : "US stock"}
            </small>
          )}
          {chart.length ? (
            <Spark values={chart.map((r) => r[4])} positive={m.change >= 0} />
          ) : (
            <span />
          )}
          <span className="numbers">
            <b>{live && !current ? "—" : cash(m.c)}</b>
            <small className={m.change >= 0 ? "up" : "down"}>
              {live && !current
                ? feed
                  ? "Unavailable"
                  : "Loading"
                : percent(m.change)}
            </small>
          </span>
          {!mini && (
            <small className="marketdate">
              {live ? current?.time : date(m.day)}
            </small>
          )}
        </button>
        {!mini && (
          <Icon
            title={watch.includes(v) ? "Remove " + v : "Add " + v}
            active={watch.includes(v)}
            onClick={() => toggle("watch", v)}
          >
            <Star fill={watch.includes(v) ? "currentColor" : "none"} />
          </Icon>
        )}
      </div>
    );
  }
  function empty(title: string, button: string, action: () => void) {
    return (
      <div className="empty">
        <Layers3 />
        <p>{title}</p>
        <button className="primary" onClick={action}>
          {button}
        </button>
      </div>
    );
  }
  function plot(full: boolean) {
    if (live && (!fresh || !ticker))
      return (
        <div className="panel plot">
          {feedError || feed ? (
            empty("Could not load " + s + " market data.", "Retry", retry)
          ) : (
            <div className="empty">
              <img className="prysmMark" width="36" alt="" src="/mark.svg" />
              Loading market data…
            </div>
          )}
        </div>
      );
    return (
      <section className={"panel plot " + (full ? "fullscreen" : "")}>
        <div className="row between">
          <button className="row asset" onClick={() => open("asset")}>
            <Coin s={s} />
            <strong>{names[s]}</strong>
            <small>
              {s}
              {crypto(s) ? "/USD" : ""}
            </small>
            <ChevronDown size={17} />
          </button>
          <div className="row tools">
            <Icon
              title={
                watch.includes(s) ? "Remove from watchlist" : "Add to watchlist"
              }
              active={watch.includes(s)}
              onClick={() => toggle("watch", s)}
            >
              <Star fill={watch.includes(s) ? "currentColor" : "none"} />
            </Icon>
            <Icon
              title={full ? "Minimize" : "Expand chart"}
              onClick={() => (full ? close() : open("full"))}
            >
              {full ? <Minimize2 /> : <Maximize2 />}
            </Icon>
          </div>
        </div>
        <div className="price row" title={"Change since " + date(rows[0][0])}>
          <strong>{cash(shown)}</strong>
          <span className={diff >= 0 ? "up" : "down"}>
            {diff >= 0 ? (
              <ArrowUpRight size={16} />
            ) : (
              <ArrowDownRight size={16} />
            )}
            {Math.abs(gain).toFixed(2)}%
          </span>
          <small>
            {diff >= 0 ? "+" : "−"}
            {cash(Math.abs(diff))}
          </small>
        </div>
        <div className="row between controls">
          <div className="row periods">
            {Object.keys(periods)
              .filter((v) => !live || v !== "1Y" || !crypto(s))
              .map((v) => (
                <button
                  key={v}
                  className={
                    period === v ||
                    (live && crypto(s) && period === "1Y" && v === "All")
                      ? "chosen"
                      : ""
                  }
                  onClick={() => update({ period: v })}
                >
                  {v}
                </button>
              ))}
          </div>
          <div className="row types">
            <Icon
              title="Line chart"
              active={!candles}
              onClick={() => candle(false)}
            >
              <ChartSpline />
            </Icon>
            <Icon
              title="Candlestick chart"
              active={candles}
              onClick={() => candle(true)}
            >
              <ChartCandlestick />
            </Icon>
            <Icon
              title="Toggle volume"
              active={volume}
              onClick={() => update({ volume: !volume })}
            >
              <ChartNoAxesColumn />
            </Icon>
          </div>
        </div>
        <Chart rows={rows} candles={candles} volume={volume} />
        <div className="source row between">
          <span>
            {ticker ? (
              <>
                {ticker.provider} · {ticker.time} · {ticker.status}
                <br />
                {intra ? "6h chart" : "Daily chart"} · {source(s)} through{" "}
                {date(rows.at(-1)![0])}
              </>
            ) : (
              source(s) + " · " + date(active.day) + (crypto(s) ? " UTC" : "")
            )}
          </span>
          <button
            className="row"
            onClick={() => {
              go(6);
            }}
          >
            <Sparkles size={14} />
            Ask about chart
          </button>
        </div>
      </section>
    );
  }
  function card(e: Entry) {
    const checked = saved.includes(e.id);
    return (
      <article key={e.id} className="panel story">
        <button className="storybody" onClick={() => read(e)}>
          <span className={"art art" + (assets.indexOf(e.s) % 3)} />
          <span className="row storytop">
            <Coin s={e.s} />
            {e.s}
            <small>·</small>
            <small>{crypto(e.s) ? "Crypto" : "US stocks"}</small>
          </span>
          <strong>{e.title}</strong>
          <p>{e.summary}</p>
          <span className="row between storyfoot">
            <small>{date(e.day)}</small>
            <ArrowUpRight size={17} />
          </span>
        </button>
        <Icon
          title={checked ? "Unsave insight" : "Save insight"}
          active={checked}
          onClick={() => toggle("saved", e.id)}
        >
          <Bookmark fill={checked ? "currentColor" : "none"} />
        </Icon>
      </article>
    );
  }
  useEffect(() => {
    if (page === 7)
      fetch("/api/usage")
        .then((r) => r.json())
        .then((v) => showUsage(v.messages))
        .catch(() => {});
  }, [page]);
  return (
    <div
      className={
        "shell " +
        (p.compact ? "compact " : "") +
        (collapsed ? "slim " : "") +
        (drawer ? "drawer" : "")
      }
    >
      {drawer && (
        <button
          className="scrim"
          aria-label="Close navigation"
          onClick={() => menu(false)}
        />
      )}
      <aside>
        <button className="brand row" onClick={() => location.assign("/")}>
          <img src="/mark.svg" alt="" />
          prysm
        </button>
        <nav>
          <label>Workspace</label>
          {[0, 1, 2, 3].map(nav)}
          <label>Library</label>
          {[4, 5].map(nav)}
          <a href="/scorecard" title="Scorecard" className="navitem">
            <Layers3 />
            <span>Scorecard</span>
          </a>
        </nav>
        <div className="sidebottom">
          <button
            className="promo"
            onClick={() => go(6)}
            aria-label="Open Prysm Analyst"
          >
            <img
              className="prysmMark"
              src="/mark.svg"
              width="42"
              height="44"
              alt=""
            />
            <strong>Prysm Analyst</strong>
            <span className="primary row">
              <Sparkles size={16} />
              Ask Prysm
            </span>
          </button>
          {nav(7)}
          {nav(8)}
        </div>
      </aside>
      <main>
        <header>
          <div className="row">
            <span className="desk">
              <Icon title="Toggle sidebar" onClick={() => collapse(!collapsed)}>
                <PanelLeft />
              </Icon>
            </span>
            <span className="mobile">
              <Icon title="Menu" onClick={() => menu(!drawer)}>
                <Menu />
              </Icon>
            </span>
            <button
              className="smallbrand row"
              onClick={() => location.assign("/")}
            >
              <img src="/mark.svg" alt="" />
              prysm
            </button>
            <button
              className="search row"
              onClick={() => open("search")}
              aria-label="Search"
            >
              <Search size={18} />
              <span>Search assets, pages...</span>
              <kbd>⌘ K</kbd>
            </button>
          </div>
          <div className="row headright">
            <a
              className="verifiedMark"
              href="/app/billing"
              title="Verified account · Manage subscription"
            >
              <BadgeCheck size={16} />
              {plan}
            </a>
            <Theme />
            <button
              className="replay row"
              onClick={() => {
                if (page === 3) {
                  setMode("live");
                  go(0);
                } else {
                  setMode(mode === "live" ? "replay" : "live");
                  if (![0, 1, 2, 6].includes(page)) go(0);
                }
              }}
              title="Switch between latest quotes and archive"
            >
              <i />
              {mode === "live" && page !== 3 ? "Latest" : "Replay mode"}
              <ChevronDown size={13} />
            </button>
            <span className={"bell " + (p.read ? "" : "dot")}>
              <Icon
                title="Notifications"
                onClick={() => {
                  open("alerts");
                  update({ read: true });
                }}
              >
                <Bell />
              </Icon>
            </span>
            <button
              className="profile row"
              aria-label="Profile"
              onClick={() => open("profile")}
            >
              <span>
                {name
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((n) => n[0])
                  .join("")
                  .toUpperCase()}
              </span>
              <ChevronDown size={15} />
            </button>
          </div>
        </header>
        <div className="content">
          <div className="row between heading">
            <h1>{page === 0 ? "Market overview" : pages[page]}</h1>
            {live ? (
              <button
                className="datebtn row archivebtn"
                onClick={() => setMode("replay")}
              >
                <History />
                Market replay
              </button>
            ) : page < 4 || page === 6 ? (
              datePicker
            ) : page === 5 ? (
              <button className="primary" onClick={() => edit()}>
                <Plus />
                New note
              </button>
            ) : null}
          </div>
          {live && feedError && (
            <button className="down" onClick={retry}>
              Refresh failed. Prices may be stale. Retry
            </button>
          )}
          {!live && [0, 6].includes(page) && (
            <div className="sessionstrip row between">
              <span>
                Replay · {s} · {date(active.day)}
              </span>
              <div className="row">
                <button
                  onClick={() => move(-1)}
                  disabled={!prev}
                  aria-label="Previous session"
                >
                  <ChevronLeft size={17} />
                </button>
                <button
                  onClick={() => move(1)}
                  disabled={!next}
                  aria-label="Next session"
                >
                  <ChevronRight size={17} />
                </button>
                <button className="quietlink" onClick={() => setMode("live")}>
                  Back to latest
                </button>
              </div>
            </div>
          )}
          {page === 0 && (
            <div className="overview">
              {plot(false)}
              <section className="panel watch">
                <div className="row between">
                  <h2>Watchlist</h2>
                  <Icon title="Edit watchlist" onClick={() => open("watch")}>
                    <Plus />
                  </Icon>
                </div>
                {watch.length ? (
                  <>
                    <div className="watchrows">
                      {watch
                        .filter((v) => live || assets.includes(v))
                        .slice(0, 6)
                        .map((v) => line(v, true))}
                    </div>
                    <button className="view row" onClick={() => go(2)}>
                      View watchlist <ArrowRight size={16} />
                    </button>
                  </>
                ) : (
                  empty("Your watchlist is empty", "Add assets", () =>
                    open("watch"),
                  )
                )}
              </section>
            </div>
          )}
          {page === 3 && (
            <div className="sessionstrip row between">
              <span>Replay archive · {date(day)}</span>
              <a className="quietlink" href="/scorecard">
                Live records →
              </a>
            </div>
          )}
          {live &&
            [1, 2].includes(page) &&
            (detail && page === 1 ? (
              <InstrumentView
                key={detail}
                symbol={detail}
                back={() => go(1)}
                watch={watch}
                toggle={(v) => toggle("watch", v)}
                owner={user.id}
              />
            ) : (
              <Explorer
                key={page}
                only={page === 2}
                watch={watch}
                toggle={(v) => toggle("watch", v)}
                open={openMarket}
              />
            ))}
          {!live && [1, 2, 3].includes(page) && (
            <div className="row between toolbar">
              <div className="field row">
                <Search size={17} />
                <input
                  value={query}
                  onChange={(e) => search(e.target.value)}
                  placeholder="Find an asset"
                  aria-label="Find an asset"
                />
              </div>
              {page === 2 ? (
                <button className="primary" onClick={() => open("watch")}>
                  <Plus />
                  Add assets
                </button>
              ) : (
                <div className="periods row">
                  {["All", "Crypto", "US stocks"].map((v) => (
                    <button
                      key={v}
                      className={category === v ? "chosen" : ""}
                      onClick={() => filter(v)}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {!live && [1, 2].includes(page) && (
            <section className="panel table">
              {!!list.length ? (
                <>
                  <div className="tablehead">
                    <span>Asset</span>
                    <span className="markettype">Market</span>
                    <span>Trend</span>
                    <span>Price / 1D</span>
                    <span className="marketdate">Session</span>
                  </div>
                  {list.map((v) => line(v))}
                  <small>
                    {live
                      ? "USD · Coinbase 24-hour changes and Nasdaq session changes · Quotes refresh every 30 seconds and may be delayed."
                      : "Prices in USD · Coinbase Exchange and Stock Analysis · Last available close"}
                  </small>
                </>
              ) : (
                empty(
                  "No assets to display",
                  page === 2 ? "Manage watchlist" : "Reset filters",
                  () => {
                    search("");
                    filter("All");
                    if (page === 2) open("watch");
                  },
                )
              )}
            </section>
          )}
          {page === 0 && live && latest && (
            <details className="ledgerfold">
              <summary className="row between">
                <span className="row">
                  <Layers3 size={17} /> Prism View · {s}
                </span>
                <span className="row">
                  Latest locked record <ChevronDown size={15} />
                </span>
              </summary>
              <Prism row={latest} />
            </details>
          )}
          {[0, 3, 4].includes(page) && (
            <section>
              {page === 0 && (
                <div className="row between subsection">
                  <h2>
                    Reasoning Ledger{" "}
                    {live && <small> · Replay · {date(day)}</small>}
                  </h2>
                  <button className="link row" onClick={() => go(3)}>
                    View all <ArrowRight size={16} />
                  </button>
                </div>
              )}
              {reports.length ? (
                <div className="cards">{reports.map(card)}</div>
              ) : (
                empty(
                  page === 4
                    ? "Bookmark a Ledger entry to keep it here."
                    : "No matching entries",
                  "Browse ledger",
                  () => go(3),
                )
              )}
            </section>
          )}
          {page === 5 &&
            (notes.length ? (
              <div className="cards">
                {notes.map((n) => (
                  <button
                    className="panel notecard"
                    key={n.id}
                    onClick={() => edit(n)}
                  >
                    <span className="row">
                      <Coin s={n.s} />
                      {n.s}
                      <small>{date(n.day)}</small>
                    </span>
                    <h2>{n.title}</h2>
                    <p>{n.text}</p>
                  </button>
                ))}
              </div>
            ) : (
              empty(
                "Keep your observations alongside the market date.",
                "Write your first note",
                () => edit(),
              )
            ))}
          {page === 6 && ready && (
            <Reader
              owner={user.id}
              s={s}
              live={live}
              day={day}
              period={period}
              initial={p.thread}
              saveThread={(thread) => update({ thread })}
              saveNote={(v) =>
                edit({
                  id: 0,
                  title: v.q.slice(0, 100),
                  text: [v.a, v.facts, v.citation].join("\n"),
                  s: v.s || s,
                  day: v.day || day,
                })
              }
              switchAsset={() => open("asset")}
            />
          )}
          {page === 7 && (
            <section className="panel info">
              <h2>Account</h2>
              <p>
                {user.email || "Passkey verified"} · {sync}
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (profile.trim()) {
                    update({ name: profile.trim() });
                    notify("Profile updated");
                  }
                }}
              >
                <label>
                  Display name
                  <input
                    required
                    maxLength={36}
                    value={profile}
                    onChange={(e) => rename(e.target.value)}
                  />
                </label>
                <button className="primary">Save profile</button>
              </form>
              <hr />
              <div className="row between">
                <h2>Appearance</h2>
                <Theme />
              </div>
              <label className="row">
                <input
                  type="checkbox"
                  checked={p.compact}
                  onChange={() => update({ compact: !p.compact })}
                />
                Compact tables
              </label>
              <div className="row between">
                <a className="verifiedMark" href="/app/billing">
                  <BadgeCheck size={16} /> {plan} · Manage plan
                </a>
                <small>
                  {usage && usage.count + " / " + usage.max + " messages today"}
                </small>
              </div>
              <h2>Workspace data</h2>
              <div className="row buttons">
                <a
                  className="secondary"
                  href={
                    "data:application/json;charset=utf-8," +
                    encodeURIComponent(JSON.stringify(p, null, 2))
                  }
                  download="prysm-workspace.json"
                >
                  <Download />
                  Export data
                </a>
                <button className="secondary" onClick={() => open("reset")}>
                  <Trash2 />
                  Reset workspace
                </button>
              </div>
            </section>
          )}
          {page === 8 && (
            <section className="panel info">
              <h2>Exploring Prysm</h2>
              <p>
                Use the calendar to replay any day in 2024 or 2025. Pick a
                symbol to change the chart. Use the arrow keys on the chart to
                inspect an interval, or press Ctrl / ⌘ + K to find another
                asset.
              </p>
              <h3>How to read the data</h3>
              <p>
                The overview shows change across the selected period. The
                watchlist shows change since the prior close. Sparklines show a
                recent price trend. Stocks use the last available trading day on
                weekends and holidays. Long charts combine candles to fit the
                screen.
              </p>
              <h3>Where the numbers come from</h3>
              <p>
                Crypto prices are archived Coinbase Exchange USD candles in UTC.
                US equity prices are historical Stock Analysis session closes.
                Available data starts in October 2023. Chart ranges are limited
                to this archive.
              </p>
              <h3>Research and privacy</h3>
              <p>
                The Ledger uses descriptive rules applied to historical prices
                and volume. The Analyst runs on the server. Live mode requests
                Coinbase ticks and checks Nasdaq every 30 seconds. The chart
                uses six-hour or daily candles and can lag the latest quote.
                Notes sync to your verified account. Export them in Settings
                before clearing your browser.
              </p>
            </section>
          )}
          <footer>
            <Info size={14} />
            For education only. Quotes may be delayed. Trading involves risk of
            loss.
          </footer>
        </div>
      </main>
      {modal === "full" && (
        <Modal wide close={close} name="">
          {plot(true)}
        </Modal>
      )}
      {["watch", "search", "asset"].includes(modal) && (
        <Modal
          name={
            modal === "watch"
              ? "Edit watchlist"
              : modal === "search"
                ? "Search"
                : "Select asset"
          }
          close={close}
        >
          <div className="field row">
            <Search />
            <input
              autoFocus
              aria-label="Search assets"
              value={query}
              onKeyDown={(e) => {
                if (e.key === "Enter")
                  e.currentTarget
                    .closest("dialog")
                    ?.querySelector<HTMLButtonElement>(".options button")
                    ?.click();
              }}
              onChange={(e) => search(e.target.value)}
              placeholder={
                modal === "search"
                  ? "Search assets and pages"
                  : "Search by name or ticker"
              }
            />
          </div>
          {expanded && (
            <div className="r3filters">
              {["All", "Crypto", "Stocks"].map((k) => (
                <button
                  key={k}
                  aria-pressed={kind === k}
                  onClick={() => setKind(k)}
                >
                  {k}
                </button>
              ))}
            </div>
          )}
          <div className="options">
            {modal === "search" && match("Open Scorecard") && (
              <button onClick={() => location.assign("/scorecard")}>
                Open Scorecard
              </button>
            )}
            {modal === "search" && match("New note") && (
              <button onClick={() => edit()}>New note</button>
            )}
            {modal === "search" &&
              pages.map((v, i) => {
                const I = icons[i];
                return match(v) ? (
                  <button key={v} onClick={() => go(i)}>
                    <I />
                    {v}
                    <ArrowUpRight />
                  </button>
                ) : null;
              })}
            {(expanded ? hits.map((a) => a[0]) : matches).map((v) => (
              <button
                key={v}
                onClick={() => {
                  if (modal === "watch") toggle("watch", v);
                  else if (!assets.includes(v)) openMarket(v);
                  else if (page === 6 && modal === "asset") {
                    update({ s: v });
                    close();
                  } else select(v);
                }}
              >
                <Coin s={v} />
                {names[v] || hits.find((a) => a[0] === v)?.[1]}
                <small>{v}</small>
                {modal === "watch" ? (
                  watch.includes(v) ? (
                    <Check className="up" />
                  ) : (
                    <Plus />
                  )
                ) : (
                  <ArrowUpRight />
                )}
              </button>
            ))}
            {!(expanded ? hits : matches).length &&
              !(modal === "search" && pages.some(match)) && (
                <p>No results. Try a different name.</p>
              )}
          </div>
          {modal === "watch" && (
            <button className="primary" onClick={close}>
              Done · {watch.length} selected
            </button>
          )}
        </Modal>
      )}
      {modal === "date" && (
        <Modal name="Market replay" close={close}>
          <p>
            Explore historical sessions from January 2024 through December 2025.
            Stock prices use the last available close.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setMode("replay");
              update({ day: draftDate });
              close();
            }}
          >
            <label>
              Replay date
              <input
                type="date"
                aria-label="Replay date"
                required
                min={minDate}
                max={maxDate}
                value={draftDate}
                onChange={(e) => pick(e.target.value)}
              />
            </label>
            <button className="primary">Apply date</button>
          </form>
        </Modal>
      )}
      {modal === "alerts" && (
        <Modal name="Notifications" close={close}>
          <div className="options">
            <button onClick={() => go(3)}>
              <BookOpen />
              Ledger for {date(day)}
              <ArrowRight />
            </button>
            <button onClick={() => go(8)}>
              <History />
              How market replay works
              <ArrowRight />
            </button>
          </div>
        </Modal>
      )}
      {modal === "profile" && (
        <Modal name={name} close={close}>
          <small>
            {user.email || "Passkey verified"} · {sync}
          </small>
          <button
            className="secondary"
            onClick={async () => {
              await pending.current;
              const { error } = await fetch("/api/account", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "out" }),
              }).then((r) => r.json());
              if (!error) location.replace("/");
              else notify(String(error));
            }}
          >
            Sign out
          </button>
          <a href="/app/billing" className="secondary">
            <BadgeCheck size={16} /> My subscription
          </a>
          <div className="options">{[5, 7, 8].map(nav)}</div>
        </Modal>
      )}
      {modal === "reset" && (
        <Modal name="Reset workspace?" close={close}>
          <p>
            This removes your notes, watchlist changes, saved insights and
            profile from this workspace.
          </p>
          <button
            className="secondary down"
            onClick={() => {
              setP(pStart);
              rename(pStart.name);

              close();
              notify("Workspace reset");
            }}
          >
            Confirm reset
          </button>
        </Modal>
      )}
      {entry && (
        <Modal name="Reasoning Ledger" close={close}>
          <div className="row">
            <Coin s={entry.s} />
            {names[entry.s]}
            <small>{date(entry.day)}</small>
          </div>
          <h2>{entry.title}</h2>
          <p>{entry.body}</p>
          <h3>Inside the session</h3>
          <p>
            {entry.range} {entry.volume}
          </p>
          <h3>Context</h3>
          <p>
            {entry.context} Prices and volume alone cannot establish what caused
            a move.
          </p>
          <small>{source(entry.s)} · Historical data · USD</small>
          <div className="buttons row">
            <button
              className="primary"
              onClick={() => {
                setMode("replay");
                update({ day: entry.end });
                select(entry.s);
              }}
            >
              View chart
            </button>
            <button
              className="secondary"
              onClick={() => edit(undefined, entry.s, entry.end)}
            >
              Add note
            </button>
            <Icon
              title="Bookmark"
              onClick={() => toggle("saved", entry.id)}
              active={saved.includes(entry.id)}
            >
              <Bookmark
                fill={saved.includes(entry.id) ? "currentColor" : "none"}
              />
            </Icon>
          </div>
        </Modal>
      )}
      {modal === "note" && (
        <Modal name={draft.id ? "Edit note" : "New note"} close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!draft.title.trim()) return;
              update({
                notes: [
                  { ...draft, id: draft.id || Date.now() },
                  ...notes.filter((n) => n.id !== draft.id),
                ],
              });
              close();
              notify("Note saved");
            }}
          >
            <div className="row">
              <select
                aria-label="Asset"
                value={draft.s}
                onChange={(e) => write({ ...draft, s: e.target.value })}
              >
                {assets.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
              <small>{date(draft.day)}</small>
            </div>
            <input
              placeholder="Title"
              aria-label="Title"
              maxLength={100}
              required
              value={draft.title}
              onChange={(e) => write({ ...draft, title: e.target.value })}
            />
            <textarea
              maxLength={10000}
              rows={6}
              placeholder="Your observations"
              aria-label="Your observations"
              value={draft.text}
              onChange={(e) => write({ ...draft, text: e.target.value })}
            />
            <div className="row between">
              <button className="primary">Save note</button>
              {draft.id > 0 && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => open("delete")}
                >
                  Delete
                </button>
              )}
            </div>
          </form>
        </Modal>
      )}
      {modal === "delete" && (
        <Modal name="Delete this note?" close={close}>
          <div className="row buttons">
            <button className="secondary" onClick={() => open("note")}>
              Cancel
            </button>
            <button
              className="secondary down"
              onClick={() => {
                update({ notes: notes.filter((n) => n.id !== draft.id) });
                close();
              }}
            >
              Delete note
            </button>
          </div>
        </Modal>
      )}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </div>
  );
}
