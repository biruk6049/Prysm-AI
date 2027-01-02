"use client";
import { BadgeCheck } from "lucide-react";
import { useEffect, useState, useRef, ReactNode } from "react";
import {
  RefreshCw,
  LayoutDashboard,
  ChartCandlestick,
  Radar,
  Star,
  BookOpen,
  Bookmark,
  NotebookPen,
  Settings,
  Palette,
  LifeBuoy,
  Search,
  PanelLeft,
  ChevronDown,
  Bell,
  ArrowUpRight,
  ArrowDownRight,
  Plus,
  ArrowRight,
  ChartNoAxesColumn,
  ChartSpline,
  Maximize2,
  Minimize2,
  Sparkles,
  X,
  Menu,
  Check,
  Download,
  Trash2,
  Layers3,
} from "lucide-react";
import {
  assets,
  crypto,
  date,
  cash,
  percent,
  research,
  source,
  windowData,
  names,
  periods,
  Entry,
} from "../lib/market";
import { Theme } from "./theme";
import { useFeed } from "./feed";
import type { User } from "@supabase/supabase-js";
import type { Alert } from "../lib/alerts";
import { levelNames } from "../lib/alert-rules";
import { Prism, useRecords } from "./snapshot";
import { Explorer, InstrumentView, findList, useList } from "./explorer";
import { Reader } from "./reader";
import { DayTrader } from "./day-trader";
import { LatestSignal, SignalLog, useSignals } from "./signal/log";
import { OnboardingFlow } from "./onboarding/flow";
import { isForex, fxPrice, marketSlug, pairFromSlug } from "../lib/forex/pairs";
import { ForexRiskProfile } from "./forex/risk";
import type { Preferences } from "../lib/settings/schema";
import { applyPreferences } from "./settings/preferences";
import { browserUsage } from "./browser-usage";

import { Chart, Spark } from "./chart";

const navigation = [
  { name: "Dashboard", route: "", icon: LayoutDashboard },
  { name: "Markets", route: "markets", icon: ChartCandlestick },
  { name: "Watchlist", route: "watchlist", icon: Star },
  { name: "Reasoning Ledger", route: "ledger", icon: BookOpen },
  { name: "Saved insights", route: "saved", icon: Bookmark },
  { name: "Notebook", route: "notebook", icon: NotebookPen },
  { name: "Prysm AI", route: "analyst", icon: Sparkles },
  { name: "Settings", route: "settings", icon: Settings },
  { name: "Help", route: "help", icon: LifeBuoy },
  { name: "Day Trader", route: "day-trader", icon: Radar },
];
const pages = navigation.map(item => item.name);
const routes = navigation.map(item => item.route);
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
  forexRiskAcknowledged: false,
  onboardingStep: 0,
  compact: false,
  thread: [] as Message[],
  watch: assets.slice(0, 6),
  saved: [] as string[],
  snapshots: {} as Record<string, Entry>,
  notes: [] as Note[],
  s: "BTC",
  volume: true,
  name: "Member",
  read: false,
  period: "1M",
};
const blank = { id: 0, title: "", text: "", s: "BTC", day: "" };
export default function Workspace({
  plan,
  user,
  preferences,
  browserOnly = false,
}: {
  plan: string;
  preferences?: Preferences;
  user: Pick<User, "id" | "email" | "user_metadata">;
  browserOnly?: boolean;
}) {
  const localKey = `prysm:workspace:${user.id}`;
  const signalHistory = useSignals();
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
  const { watch, saved, notes, s, volume, period, onboardingStep } = p;
  const name = preferences?.displayName || p.name;
  useEffect(() => {
    if (preferences) applyPreferences(preferences);
  }, [preferences]);
  function update(v: Partial<typeof p>) {
    setP((prev) => ({ ...prev, ...v }));
  }
  const [page, setPage] = useState(0),
    [analystDraft, setAnalystDraft] = useState(""),
    [modal, show] = useState(""),
    [query, search] = useState(""),
    [category, filter] = useState("All");
  const today = new Date().toISOString().slice(0, 10);
  const [collapsed, collapse] = useState(false),
    [drawer, menu] = useState(false),
    [candles, candle] = useState(preferences?.chart === "candles");
  const [entry, read] = useState<Entry | null>(null),
    [draft, write] = useState(blank);
  const [detail, showDetail] = useState(""),
    [kind, setKind] = useState("All");
  const directory = useList(!!modal || page === 1 || page === 2);
  const expanded = !!modal;
  const hits = expanded ? findList(directory, query, kind).slice(0, 30) : [];
  const {
    feed,
    error: feedError,
    retry,
  } = useFeed(
    page === 3
      ? assets.join(",")
      : page === 0
        ? [...new Set([s, ...watch.slice(0, 6), ...assets.slice(0, 3)])].join(
            ",",
          )
        : "-",
    page === 3,
  );
  const { archive } = useRecords(!!feed);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [alertError, setAlertError] = useState("");
  const [quietState, setQuietState] = useState(false);
  const [alertsEnabled, enableAlerts] = useState(true);
  const [alertDot, setAlertDot] = useState(false);
  const [checkedAt, setCheckedAt] = useState(0);
  const [toast, notify] = useState(""),
    [profile, rename] = useState(name);
  useEffect(() => {
    let loadPending = false, again = false;
    const ctrl = new AbortController();
    async function loadAlerts() {
      if (ctrl.signal.aborted || document.hidden) return;
      if (loadPending) { again = true; return; }
      loadPending = true;
      try {
        const res = await fetch("/api/alerts/check", { cache: "no-store", signal: ctrl.signal });
        if (res.ok) {
          const data = await res.json();
          if (ctrl.signal.aborted) return;
          setAlerts(data.alerts || []);
          setCheckedAt(Date.now());
          enableAlerts(data.enabled);
          const fired: Alert[] = data.triggered || [];
          if (fired.length) {
            setAlertDot(true);
            const first = fired[0];
            const value = first.observedPrice ?? first.targetPrice;
            notify(`${first.symbol} · ${levelNames[first.kind]} reached at ${isForex(first.symbol)
              ? fxPrice(first.symbol,value) : cash(value)}${fired.length > 1 ? ` · +${fired.length-1} more` : ""}. Review notifications.`);
          }
          setAlertError("");
          setQuietState(Boolean(data.quiet));
        } else if (res.status === 401) {
          setAlertError("Sign in to see alerts.");
        } else {
          setAlertError("Alerts unavailable.");
        }
      } catch {
        if (!ctrl.signal.aborted) setAlertError("Alerts unavailable.");
      } finally {
        loadPending = false;
        if (again) { again = false; void loadAlerts(); }
      }
    }
    void loadAlerts();
    const timer = setInterval(loadAlerts, 60000);
    window.addEventListener("prysm:alerts", loadAlerts);
    document.addEventListener("visibilitychange", loadAlerts);
    return () => {
      ctrl.abort();
      clearInterval(timer);
      window.removeEventListener("prysm:alerts", loadAlerts);
      document.removeEventListener("visibilitychange", loadAlerts);
    };
  }, []);
  async function removeAlert(id: string) {
    try {
      const res = await fetch("/api/alerts", {method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"delete",id})});
      if (!res.ok) throw Error();
      setAlerts(prev => prev.filter(a => a.id !== id));
      window.dispatchEvent(new Event("prysm:alerts"));
    } catch { notify("Could not remove alert. Please retry."); }
  }
  function openMarket(symbol: string) {
    go(1);
    showDetail(symbol);
    const name = directory.find((a) => a[0] === symbol)?.[2] || symbol;
    history.replaceState(
      {},
      "",
      "/app/markets/" + marketSlug(symbol.endsWith(".US") ? symbol : name),
    );
  }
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
    setAnalystDraft("");
    if (i === 7 && !browserOnly && !sync.startsWith("Sync failed")) {
      void pending.current.then(() => location.assign("/settings"));
      return;
    }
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
      setAnalystDraft("");
      filter("All");
      const part = location.pathname.split("/")[2] || "";
      if (part === "settings" && !browserOnly) {
        location.replace("/settings");
        return;
      }
      showDetail(
        part === "markets" ? pairFromSlug(location.pathname.split("/")[3] || "") : "",
      );
      setPage(Math.max(0, routes.indexOf(part)));
      close();
      menu(false);
    };
    route();
    const url = new URL(location.href);
    const symbol = url.searchParams.get("asset");
    let stopped = false;
    async function restore() {
      if (browserOnly) {
        let value = pStart;
        try {
          const saved = JSON.parse(localStorage.getItem(localKey) || "null");
          if (saved && assets.includes(saved.s) && Array.isArray(saved.watch) &&
              Array.isArray(saved.notes) && Array.isArray(saved.saved) && saved.name?.trim())
            value = { ...pStart, ...saved };
          status("Saved in this browser only");
        } catch {
          status("Storage unavailable · changes are temporary");
        }
        lastSaved.current = JSON.stringify(value);
        if (symbol && assets.includes(symbol)) value = { ...value, s: symbol };
        setP(value);
        rename(value.name);
        setReady(true);
        return;
      }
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
        if (preferences) {
          value.volume = preferences.volume;
          value.compact = preferences.compact;
          if (!preferences.saveHistory) value.thread = [];
        }
        if (
          !assets.includes(value.s) ||
          !Array.isArray(value.watch) ||
          !Array.isArray(value.saved) ||
          !Array.isArray(value.notes) ||
          !value.name?.trim()
        )
          throw Error();
        if (value.onboardingStep == null) value.onboardingStep = 1;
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
    if (browserOnly) {
      try {
        localStorage.setItem(localKey, lastSaved.current);
        status("Saved in this browser only");
      } catch {
        status("Storage unavailable · changes are temporary");
        notify("Could not save in this browser. Export your data in Settings.");
      }
      return;
    }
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
  }, [p, ready, user, browserOnly, localKey]);
  useEffect(() => {
    const timer = setTimeout(() => notify(""), 2800);
    return () => clearTimeout(timer);
  }, [toast]);
  function toggle(key: "saved" | "watch", value: string) {
    if (!ready) {
      notify(sync === "Connecting…" ? "Workspace still loading. Try again shortly." : "Reconnect before saving changes.");
      return;
    }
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
  function edit(n?: Note, sym = s, end = today) {
    write(n || { ...blank, s: sym, day: end });
    open("note");
  }
  const ticker = feed?.quotes[s];
  const fresh = feed?.history[s];
  const intra =
    crypto(s) && periods[period] <= 30 ? feed?.history[s + "6"] : undefined;
  const rows = intra?.length
    ? intra.slice(-(periods[period] * 4 + 1))
    : fresh?.length
      ? windowData({ [s]: fresh }, s, fresh.at(-1)![0], period)
      : [];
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
  const shown = ticker?.price ?? 0;
  const baseline = rows[0]?.[4] ?? 0;
  const diff = shown - baseline,
    gain = baseline ? (diff / baseline) * 100 : 0;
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
  const focus = [
    ...new Set([s, ...watch.filter((v) => assets.includes(v)), ...assets]),
  ];
  const recent = (page === 3 ? list : page === 0 ? focus : []).flatMap(
    (sym) => {
      const bars = feed?.history[sym];
      if (!bars?.length) return [];
      const quote = feed?.quotes[sym];
      const settled = bars.filter(
        (row) =>
          row[0] < today ||
          (row[0] === today &&
            !crypto(sym) &&
            quote?.status === "Market closed"),
      );
      if (settled.length < 21) return [];
      return [research({ [sym]: settled }, sym, settled.at(-1)![0])];
    },
  );
  const reports =
    page === 4
      ? saved.map((id) => p.snapshots?.[id]).filter(Boolean)
      : page === 0
        ? recent.slice(0, 3)
        : recent;
  function bookmark(item: Entry) {
    const snapshots = { ...p.snapshots };
    if (saved.includes(item.id)) delete snapshots[item.id];
    else snapshots[item.id] = item;
    update({
      snapshots,
      saved: saved.includes(item.id)
        ? saved.filter((id) => id !== item.id)
        : [item.id, ...saved],
    });
    notify(saved.includes(item.id) ? "Insight removed" : "Insight saved");
  }
  function nav(i: number) {
    const I = navigation[i].icon;
    return (
      <button
        key={i}
        onClick={() => go(i)}
        title={pages[i]}
        aria-label={pages[i]}
        data-route={routes[i]}
        aria-current={page === i ? "page" : undefined}
        className={"navitem " + (page === i ? "active" : "")}
      >
        <I />
        <span>{pages[i]}</span>
      </button>
    );
  }
  const latest = archive?.rows.find((v) => JSON.parse(v.body).s === s);
  function line(v: string, mini = false) {
    if (isForex(v)) {
      const rate = feed?.quotes[v];
      return (
        <div className="marketrow mini" key={v}>
          <button className="ticker" onClick={() => openMarket(v)}>
            <b>{v}</b>
            <LatestSignal log={signalHistory.log} symbol={v} />
            <span className="numbers" style={{ gridColumn: 3 }}>
              {rate ? fxPrice(v, rate.price) : "—"}
              <small>{rate?.reference ? "Reference" : rate?.status}</small>
            </span>
          </button>
        </div>
      );
    }
    if (!assets.includes(v))
      return (
        <div className="marketrow mini" key={v}>
          <button className="ticker" onClick={() => openMarket(v)}>
            <Coin s={v} />
            {v} <LatestSignal log={signalHistory.log} symbol={v} />
          </button>
          <span>{feed?.quotes[v] ? cash(feed.quotes[v].price) : "—"}</span>
          <span>{feed?.quotes[v] ? percent(feed.quotes[v].change) : "—"}</span>
        </div>
      );
    const current = feed?.quotes[v];
    const chart = feed?.history[v]?.slice(-26) ?? [];
    return (
      <div key={v} className={"marketrow " + (mini ? "mini" : "")}>
        <button
          className="ticker"
          onClick={() => select(v)}
          title={
            current
              ? [current.provider, current.time, current.status].join(" · ")
              : "Quote unavailable"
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
          {mini && signalHistory.log?.rows.some(r => r.signal.symbol === v) ? (
            <LatestSignal log={signalHistory.log} symbol={v} />
          ) : chart.length ? (
            <Spark
              values={chart.map((r) => r[4])}
              positive={(current?.change ?? 0) >= 0}
            />
          ) : (
            <span />
          )}
          <span className="numbers">
            <b>{!current ? "—" : cash(current.price)}</b>
            <small className={(current?.change ?? 0) >= 0 ? "up" : "down"}>
              {!current
                ? feed
                  ? "Unavailable"
                  : "Loading"
                : percent(current.change)}
            </small>
          </span>
          {!mini && <small className="marketdate">{current?.time}</small>}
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
    if (!rows.length || !ticker)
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
              .filter((v) => v !== "1Y" || !crypto(s))
              .map((v) => (
                <button
                  key={v}
                  className={
                    period === v ||
                    (crypto(s) && period === "1Y" && v === "All")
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
            {
              <>
                {ticker.provider} · As of {ticker.time} · {ticker.status}
                <br />
                {intra ? "6h chart" : "Daily chart"} · {source(s)} through{" "}
                {date(rows.at(-1)![0])}
              </>
            }
          </span>
          <button
            className="row"
            onClick={() => {
              go(6);
              setAnalystDraft(`What does the ${s} chart suggest for the next session?`);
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
          onClick={() => bookmark(e)}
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
        .then((v) => {
          const count = v.messages?.count ?? browserUsage(user.id)?.messages;
          if (v.messages && count != null) showUsage({ count, max: v.messages.max });
        })
        .catch(() => {});
  }, [page, user.id]);
  return (
    <ForexRiskProfile.Provider value={{
      accepted: !!p.forexRiskAcknowledged,
      acknowledge: ready ? () => update({ forexRiskAcknowledged: true }) : undefined,
    }}>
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
          {[0, 6, 9, 1, 2, 3].map(nav)}
          <label>Library</label>
          {[4, 5].map(nav)}
          <a href="/scorecard" title="Scorecard" className="navitem">
            <Layers3 />
            <span>Scorecard</span>
          </a>
        </nav>
        <div className="sidebottom">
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
            {preferences ? <a href="/settings#appearance" className="icon" aria-label="Appearance"><Palette /></a> : <Theme />}
            {page === 0 && (
              <button
                  className="quoteRefresh row"
                  onClick={retry}
                  aria-label="Refresh market data"
                  title="Refresh market data"
              >
                <RefreshCw size={14} />
                Refresh
              </button>
            )}
            <span className={"bell " + (alertDot ? "dot" : "")}>
              <Icon
                title="Notifications"
                onClick={() => {
                  open("alerts");
                  setAlertDot(false);
                  window.dispatchEvent(new Event("prysm:alerts"));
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
        <div className={page === 6 ? "content analystPage" : "content"}>
          <div className="row between heading">
            <h1>{page === 0 ? "Market overview" : pages[page]}</h1>
            {page === 6 && <button className="link row" onClick={() => go(9)}><Radar />Day Trader</button>}
            {page === 0 && (
              <button className="primary askShortcut" onClick={() => go(6)} aria-label="Ask Prysm AI">
                <Sparkles /><span>Ask Prysm</span>
              </button>
            )}
            {page === 5 ? (
              <button className="primary" onClick={() => edit()}>
                <Plus />
                New note
              </button>
            ) : null}
          </div>
          {[0, 3].includes(page) && feedError && (
            <button className="down" onClick={retry}>
              Refresh failed. Prices may be stale. Retry
            </button>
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
                      {watch.slice(0, 6).map((v) => line(v, true))}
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
          {[1, 2].includes(page) &&
            (detail && page === 1 ? (
              <InstrumentView
                key={detail}
                symbol={detail}
                back={() => go(1)}
                watch={watch}
                canSave={ready}
                toggle={(v) => toggle("watch", v)}
                owner={user.id}
              />
            ) : (
              <Explorer
                key={page}
                initialMarket={preferences?.defaultMarket}
                only={page === 2}
                signals={signalHistory.log}
                watch={watch}
                toggle={(v) => toggle("watch", v)}
                open={openMarket}
              />
            ))}
          {page === 3 && <SignalLog {...signalHistory} />}
          {page === 3 && (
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
              {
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
              }
            </div>
          )}
          {page === 0 && latest && (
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
                    Reasoning Ledger <small> · Latest completed sessions</small>
                  </h2>
                  <button className="link row" onClick={() => go(3)}>
                    View all <ArrowRight size={16} />
                  </button>
                </div>
              )}
              {page === 3 && (
                <p className="ledgerCaption">
                  Latest completed sessions · Prices in USD
                </p>
              )}
              {reports.length ? (
                <div className="cards">{reports.map(card)}</div>
              ) : page !== 4 && !feed && !feedError ? (
                <p role="status">Loading session data…</p>
              ) : page !== 4 && (!query || feedError) ? (
                empty("Session data unavailable", "Retry", retry)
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
          {page === 9 && ready && <DayTrader key={user.id} owner={user.id} watch={watch}
            ask={q => { go(6); setAnalystDraft(q); }} />}
          {page === 6 && ready && (
            <Reader
              owner={user.id}
              draft={analystDraft}
              period={period}
              initial={p.thread}
              saveThread={preferences?.saveHistory === false ? undefined : (thread) => update({ thread })}
              saveNote={(v) =>
                edit({
                  id: 0,
                  title: v.q.slice(0, 100),
                  text: [v.a, v.facts, v.citation].join("\n"),
                  s: v.s || "Markets",
                  day: v.day || today,
                })
              }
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
                  {usage && usage.count + " / " + usage.max + " messages today" + (browserOnly ? " in this browser" : "")}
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
              <h3>Ask Prysm AI</h3>
              <p>
                Ask for an outlook across all markets to scan 30 instruments in
                crypto, US stocks, forex and metals. Name a group or compare
                symbols like BTC, NVDA and EUR/USD in the same question.
                Open a result for a fresh, detailed verdict. A Wait reading
                means the evidence is unclear or the data can’t support a call.
              </p>
              <p>
                Pick a symbol to change the chart. Use the arrow keys on the
                chart to inspect an interval, or press Ctrl / ⌘ + K to find
                another asset.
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
                Quotes come from Coinbase and Nasdaq, with Kraken or Stock
                Analysis as backups. The source and timestamp appear under the
                chart. The ledger uses the latest completed daily candles, so it
                can differ from the current price.
              </p>
              <h3>Research and privacy</h3>
              <p>
                The Ledger uses descriptive rules applied to historical prices
                and volume. The Analyst runs on the server. Prysm requests
                Coinbase ticks and checks Nasdaq every 30 seconds. The chart
                uses six-hour or daily candles and can lag the latest quote.
                {browserOnly ? "Notes stay in this browser." : "Notes sync to your verified account."} Export them in Settings
                before clearing your browser.
              </p>
            </section>
          )}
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
              {["All", "Crypto", "Stocks", "Forex"].map((k) => (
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
                const I = navigation[i].icon;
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
                  else select(v);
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
      {modal === "alerts" && (
        <Modal name="Notifications" close={close}>
          <div className="options">
            {alertError ? (
              <p className="errorText">{alertError}</p>
            ) : (
              <>
                {alerts.length ? (
                  <>
                    <div className="levelList">
                      {alerts.map((a) => {
                        const fmt = (n:number) => isForex(a.symbol) ? fxPrice(a.symbol,n) : cash(n);
                        return (
                        <div key={a.id} className="panel">
                          <div className="row between">
                            <b>{a.symbol} · {levelNames[a.kind]}</b>
                            <button type="button" aria-label={`Remove ${a.symbol} alert`} onClick={() => removeAlert(a.id)}><Trash2 size={16}/></button>
                          </div>
                          <span>{a.upperPrice ? `${fmt(a.targetPrice)} – ${fmt(a.upperPrice)}`
                            : `${a.condition === "above" ? "At or above" : "At or below"} ${fmt(a.targetPrice)}`}</span>
                          <p className="ledgerCaption">
                            {a.triggered ? `Triggered · ${new Date(a.triggeredAt!).toLocaleString()}`
                              : a.expires && checkedAt >= a.expires ? "Expired · Run a fresh analysis"
                              : !a.active ? "Paused" : a.expires ? `Watching until ${new Date(a.expires).toLocaleTimeString()}` : "Waiting"}
                          </p>
                          {a.observedPrice && a.observedAt && <small>Observed {fmt(a.observedPrice)} · {a.kind === "reference"
                            ? new Date(a.observedAt).toISOString().slice(0,10) : new Date(a.observedAt).toLocaleString()}</small>}
                          {a.kind === "reference" && <small>Delayed daily observation only. No live signal.</small>}
                        </div>
                      );})}
                    </div>
                    <p className="ledgerCaption">
                      {!alertsEnabled ? "In-app alerts are off in Settings." : quietState ? "Quiet hours · alerts paused."
                        : "Checked every minute while the workspace is visible. Brief price moves can be missed. Alerts never place orders."}
                    </p>
                  </>
                ) : (
                  <>
                    <p>No alerts yet. Create one from a verdict card or a Forex market.</p>
                  </>
                )}
                <button onClick={() => go(3)}>
                  <BookOpen />
                  Latest ledger entries
                  <ArrowRight />
                </button>
                <button onClick={() => go(8)}>
                  <LifeBuoy />
                  How market updates work
                  <ArrowRight />
                </button>
              </>
            )}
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
      {onboardingStep > 0 && onboardingStep <= 4 && (
        <Modal name="Getting started" close={() => {}}>
          <OnboardingFlow
            step={onboardingStep}
            complete={() => {
              const next = onboardingStep + 1;
              update({ onboardingStep: next > 4 ? 0 : next });
              if (next > 4) close();
            }}
          />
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
          <small>{source(entry.s)} · Completed session · USD</small>
          <div className="buttons row">
            <button
              className="primary"
              onClick={() => {
                select(entry.s);
              }}
            >
              View latest chart
            </button>
            <button
              className="secondary"
              onClick={() => edit(undefined, entry.s, entry.end)}
            >
              Add note
            </button>
            <Icon
              title="Bookmark"
              onClick={() => bookmark(entry)}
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
                {!assets.includes(draft.s) && <option>{draft.s}</option>}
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
    </ForexRiskProfile.Provider>
  );
}
