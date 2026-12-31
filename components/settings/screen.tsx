"use client";
import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowLeft, ArrowUpRight, Bell, ChartCandlestick, Check, ChevronRight, CircleUserRound,
  CreditCard, Database, Globe2, Star, LockKeyhole, Palette, Search, ShieldCheck,
  SlidersHorizontal, Sparkles, X,
} from "lucide-react";
import { defaults, type Preferences, type Settings } from "../../lib/settings/schema";
import { usePreferences } from "./preferences";
import styles from "./screen.module.css";

const sections = [
  ["profile", CircleUserRound, "Profile", "መገለጫ", "name email account display"],
  ["security", LockKeyhole, "Security", "ደህንነት", "password login sessions mfa 2fa authenticator"],
  ["appearance", Palette, "Appearance", "ገጽታ", "theme dark light system compact motion"],
  ["region", Globe2, "Language & region", "ቋንቋና ክልል", "English Amharic timezone time zone አማርኛ"],
  ["markets", ChartCandlestick, "Markets & charts", "ገበያዎችና ገበታዎች", "forex candles stocks crypto volume"],
  ["watchlists", Star, "Watchlists", "የክትትል ዝርዝሮች", "favorites symbols"],
  ["risk", SlidersHorizontal, "Risk management", "የስጋት አስተዳደር", "paper trade reward size balance limits"],
  ["analyst", Sparkles, "AI analyst", "የአይአይ ተንታኝ", "horizon detail answers history"],
  ["notifications", Bell, "Notifications", "ማሳወቂያዎች", "alerts quiet hours email"],
  ["billing", CreditCard, "Plan & billing", "ዕቅድና ክፍያ", "subscription invoices membership payment"],
  ["privacy", ShieldCheck, "Privacy", "ግላዊነት", "analytics public scorecard sharing consent"],
  ["data", Database, "Data & account", "ውሂብና መለያ", "export download delete reset workspace"],
] as const;
type Section = (typeof sections)[number][0];
type Props = { initial: Settings; email: string; provider: string; plan: string };

export function SettingsScreen({ initial, email, provider, plan }: Props) {
  const { value: p, edit, status, retry, discard } = usePreferences(initial);
  const [section, select] = useState<Section>("profile");
  const [query, search] = useState("");
  const [confirmation, type] = useState("");
  const [zones, setZones] = useState(["UTC", "Africa/Addis_Ababa", p.timezone]);
  const am = p.language === "am";
  const t = (en: string, local: string) => am ? local : en;
  const filtered = sections.filter(([key, , en, local, tags]) =>
    [key, en, local, tags].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const active = filtered.find(([key]) => key === section) || filtered[0];
  const key = active?.[0];
  const name = am ? 3 : 2;
  useEffect(() => {
    const sync = () => {
      select(sections.find(([id]) => id === location.hash.slice(1))?.[0] ?? "profile");
      type("");
      search("");
    };
    sync();
    setZones(["UTC", ...Intl.supportedValuesOf("timeZone")]);
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  function field(title: string, control: ReactNode, hint?: string) {
    return <label className={styles.field}>
      <span>{title}{hint && <small>{hint}</small>}</span>{control}
    </label>;
  }
  function toggle(k: keyof Preferences, en: string, local: string, hint?: string) {
    return field(t(en, local), <input type="checkbox" role="switch" checked={!!p[k]}
      onChange={e => edit({ [k]: e.target.checked })} />, hint);
  }
  function choice(k: keyof Preferences, title: string, options: string[], labels?: string[]) {
    return field(title, <select value={String(p[k])} onChange={e => edit({ [k]: e.target.value })}>
      {options.map((v, i) => <option key={v} value={v}>{labels?.[i] ?? v}</option>)}
    </select>);
  }
  function number(k: "balance" | "riskPercent" | "minRR" | "maxPositions", title: string, min: number, max: number) {
    return field(title, <input type="number" min={min} max={max} step={k === "maxPositions" ? 1 : 0.01}
      value={Number.isNaN(p[k]) ? "" : p[k]} onChange={e => edit({ [k]: e.target.valueAsNumber })} />, `${min} – ${max}`);
  }
  const message = {
    saved: t("Saved", "ተቀምጧል"), saving: t("Saving…", "እየተቀመጠ ነው…"),
    error: t("Couldn’t save", "ማስቀመጥ አልተቻለም"), invalid: t("Check your entries", "ያስገቡትን ያረጋግጡ"),
    conflict: t("Updated elsewhere", "በሌላ ቦታ ተቀይሯል"),
  }[status];
  return (
    <main className={styles.page}>
      <div className={styles.top}>
        <a className="row" href="/app"><ArrowLeft size={17} /> {t("Workspace", "የሥራ ቦታ")}</a>
        <div className="row" role="status">
          {status === "saved" && <Check size={17} />} {message}
          {status === "error" && <button onClick={retry}>{t("Retry", "ደግመው ይሞክሩ")}</button>}
          {status === "conflict" && <button onClick={discard}>{t("Discard & reload", "ትተው ዳግም ይክፈቱ")}</button>}
        </div>
      </div>
      <h1>{t("Settings", "ቅንብሮች")}</h1>
      <div className={styles.columns}>
        <div className={styles.index}>
          <div className={styles.search}>
            <Search size={17} />
            <input type="search" aria-label={t("Search settings", "ቅንብሮችን ይፈልጉ")}
              placeholder={t("Search settings", "ቅንብሮችን ይፈልጉ")} value={query} onChange={e => search(e.target.value)} />
            {query && <button aria-label={t("Clear", "አጽዳ")} onClick={() => search("")}><X size={16} /></button>}
          </div>
          <nav aria-label={t("Settings sections", "የቅንብሮች ክፍሎች")}>
            {filtered.map(item => {
              const [id, Icon] = item;
              return <a key={id} href={"#" + id} aria-current={key === id ? "page" : undefined}
                onClick={() => { select(id); search(""); type(""); }}>
                <Icon size={17} />{item[name]}<ChevronRight size={14} />
              </a>;
            })}
          </nav>
          {active && <select className={styles.mobile} aria-label={t("Choose section", "ክፍል ይምረጡ")}
            value={key} onChange={e => { location.hash = e.target.value; search(""); }}>
            {filtered.map(item => <option key={item[0]} value={item[0]}>{item[name]}</option>)}
          </select>}
        </div>
        {active ? <section className={styles.card}>
          <h2>{active[name]}</h2>
          <fieldset disabled={status === "conflict"}>
            {key === "profile" && <>
              <div className={styles.profile}>
                <b>{(p.displayName || email || "P").slice(0, 1).toUpperCase()}</b>
                <div>{email || t("Passkey account", "የይለፍ ቁልፍ መለያ")}<small>{provider} · {plan}</small></div>
              </div>
              {field(t("Display name", "የሚታይ ስም"), <input maxLength={36} placeholder={t("Member", "አባል")}
                value={p.displayName} onChange={e => edit({ displayName: e.target.value })} />)}
              <a href="#security">{t("Manage account security", "የመለያ ደህንነትን ያስተዳድሩ")} <ChevronRight size={16} /></a>
            </>}
            {key === "security" && <>
              <p>{t("Signed in with", "የገቡበት መንገድ")} {provider}</p>
              <a href="/forgot-password">{t("Reset password", "የይለፍ ቃል ይቀይሩ")} <ArrowUpRight size={16} /></a>
            </>}
            {key === "appearance" && <>
              {choice("theme", t("Theme", "ገጽታ"), ["system", "light", "dark"], am ? ["የመሣሪያው", "ብርሃን", "ጨለማ"] : ["System", "Light", "Dark"])}
              {toggle("compact", "Compact tables", "የታመቁ ሰንጠረዦች")}
              {toggle("reducedMotion", "Reduce motion", "እንቅስቃሴን ቀንስ")}
            </>}
            {key === "region" && <>
              {choice("language", t("Language", "ቋንቋ"), ["en", "am"], ["English", "አማርኛ"])}
              {choice("timezone", t("Time zone", "የሰዓት ሰቅ"), Array.from(new Set([...zones, p.timezone])))}
              <button onClick={() => edit({ timezone: Intl.DateTimeFormat().resolvedOptions().timeZone })}>
                {t("Use device time zone", "የመሣሪያውን የሰዓት ሰቅ ተጠቀም")}
              </button>
            </>}
            {key === "markets" && <>
              {choice("defaultMarket", t("Market filter", "የገበያ ማጣሪያ"), ["All", "Stocks", "Crypto", "Forex"], am ? ["ሁሉም", "አክሲዮን", "ክሪፕቶ", "ፎሬክስ"] : undefined)}
              {choice("chart", t("Chart style", "የገበታ ዓይነት"), ["line", "candles"], am ? ["መስመር", "ሻማ"] : ["Line", "Candles"])}
              {toggle("volume", "Show volume", "የግብይት መጠን አሳይ")}
            </>}
            {key === "watchlists" && <a href="/app/watchlist">{t("Open watchlist", "የክትትል ዝርዝር ክፈት")} <ArrowUpRight size={16} /></a>}
            {key === "risk" && <>
              <p>{t("These limits apply to simulated trades. Gaps can increase losses.", "እነዚህ ገደቦች ለልምምድ ግብይት ናቸው። የዋጋ ክፍተት ኪሳራን ሊጨምር ይችላል።")}</p>
              {number("balance", t("Paper balance (USD)", "የልምምድ ሒሳብ (USD)"), 1, 1e10)}
              {number("riskPercent", t("Risk per trade (%)", "በአንድ ግብይት የሚጋለጥ መጠን (%)"), 0.01, 10)}
              {number("minRR", t("Minimum reward / risk", "ዝቅተኛ ትርፍ / ስጋት"), 0, 20)}
              {number("maxPositions", t("Open trade limit", "የክፍት ግብይት ገደብ"), 1, 100)}
            </>}
            {key === "analyst" && <>
              {choice("horizon", t("Trading horizon", "የግብይት ጊዜ"), ["scalp","intraday","swing","position"], am ? ["አጭር", "በቀን ውስጥ", "የጥቂት ቀናት", "ረጅም"] : undefined)}
              {choice("detail", t("Explanation length", "የማብራሪያ ርዝመት"), ["brief","standard","detailed"], am ? ["አጭር", "መደበኛ", "ዝርዝር"] : undefined)}
              {toggle("saveHistory", "Save conversation in workspace", "ውይይት አስቀምጥ", t("Verified verdicts stay in the locked signal log.", "የተረጋገጡ ውሳኔዎች በመዝገቡ ውስጥ ይቆያሉ።"))}
            </>}
            {key === "notifications" && <>
              {toggle("inApp", "In-app alerts", "የመተግበሪያ ማሳወቂያዎች")}
              <p>{t("Alerts are checked about once a minute while your workspace is visible. Email delivery is unavailable.",
                "የሥራ ቦታዎ ክፍት ሲሆን ማሳወቂያዎች በየደቂቃው ይፈተሻሉ። በኢሜይል መላክ አይቻልም።")}</p>
              {toggle("quietHours", "Quiet hours", "የጸጥታ ሰዓታት", p.timezone)}
              {p.quietHours && <>
                {field(t("From", "ከ"), <input type="time" value={p.quietStart} onChange={e => edit({ quietStart: e.target.value })} />)}
                {field(t("Until", "እስከ"), <input type="time" value={p.quietEnd} onChange={e => edit({ quietEnd: e.target.value })} />)}
              </>}
            </>}
            {key === "billing" && <>
              <p>{t("Current plan", "የአሁን ዕቅድ")} · {plan}</p>
              <a href="/app/billing">{t("Manage subscription and payments", "ምዝገባና ክፍያ ያስተዳድሩ")} <ArrowUpRight size={16} /></a>
            </>}
            {key === "privacy" && <>
              {toggle("analytics", "Share anonymous usage statistics", "ስም አልባ የአጠቃቀም መረጃ አጋራ")}
              {toggle("shareScorecard", "Share aggregate scorecard", "የተጠቃለለ ውጤት አጋራ")}
              <a href="/privacy">{t("Privacy policy", "የግላዊነት ፖሊሲ")} <ArrowUpRight size={16} /></a>
            </>}
            {key === "data" && <>
              <h3>{t("Reset preferences", "ቅንብሮችን ወደ ነባሪው መልስ")}</h3>
              {field(t("Type RESET to confirm", "ለማረጋገጥ RESET ይጻፉ"), <input autoComplete="off" value={confirmation}
                onChange={e => type(e.target.value)} />, t("Notes, lists and signal history are kept.", "ማስታወሻዎች፣ ዝርዝሮችና የምልክት ታሪክ ይቆያሉ።"))}
              <button className={styles.danger} disabled={confirmation !== "RESET"} onClick={() => { edit(defaults); type(""); }}>
                {t("Reset preferences", "ቅንብሮችን መልስ")}
              </button>
            </>}
          </fieldset>
        </section> : <p role="status">{t("No matching settings. Try a different search.", "ምንም ቅንብር አልተገኘም። ሌላ ቃል ይሞክሩ።")}</p>}
      </div>
    </main>
  );
}
