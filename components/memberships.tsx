"use client";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ArrowLeft,
  Check,
  Layers3,
  Zap,
  Orbit,
  Snowflake,
  ShieldCheck,
  X,
  CreditCard,
  Landmark,
  LockKeyhole,
  Clock3,
  RefreshCw,
  ReceiptText,
  BadgeCheck,
  Globe2,
  WalletCards,
} from "lucide-react";
import { Brand, Theme } from "./theme";
import { browserUsage } from "./browser-usage";
import type {
  CatalogData,
  DashboardData,
  Currency,
  Paid,
  Term,
  Plan,
} from "../lib/billing";
type Quote = CatalogData["products"][number];
const plans = ["Free", "Pro", "Elite"] as const;
const price = (n: number, c: Currency) =>
  (c === "USD" ? "$" : "ETB ") +
  (n / 100).toLocaleString("en-US", {
    minimumFractionDigits: n % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  });
const date = (n: number) =>
  new Date(n).toLocaleDateString("en-GB", {
    timeZone: "Africa/Addis_Ababa",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const link = (q: Quote) =>
  "/app/billing?plan=" + q.plan + "&term=" + q.term + "&currency=" + q.currency;
function countdown(ms: number) {
  const minutes = Math.max(0, Math.ceil(ms / 60000));
  return (
    Math.floor(minutes / 1440) +
    "d " +
    String(Math.floor(minutes / 60) % 24).padStart(2, "0") +
    "h " +
    String(minutes % 60).padStart(2, "0") +
    "m"
  );
}
function useWindow(cfg: CatalogData) {
  const [elapsed, tick] = useState(0);
  useEffect(() => {
    const start = performance.now();
    const update = () => {
      if (!document.hidden) tick(performance.now() - start);
    };
    tick(0);
    const id = setInterval(update, 10000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", update);
    };
  }, [cfg.now]);
  const end = cfg.offer?.end || 0;
  return {
    offer: end > cfg.now + elapsed ? cfg.offer : null,
    left: countdown(end - cfg.now - elapsed),
  };
}
export function OfferBar({ cfg }: { cfg: CatalogData }) {
  const { offer, left } = useWindow(cfg),
    [hidden, dismiss] = useState(false);
  useEffect(() => {
    try {
      dismiss(sessionStorage.getItem("holiday-hidden") === cfg.offer?.code);
    } catch {}
  }, [cfg.offer?.code]);
  if (!offer || hidden) return null;
  return (
    <div className="mOffer">
      <a href="/pricing">
        <Snowflake size={16} />
        Christmas offer <b>· {offer.percent}% off</b>{" "}
        <span>Pro &amp; Elite</span>
        <time>{left}</time>View plans <ArrowRight size={14} />
      </a>
      <button
        aria-label="Dismiss offer"
        onClick={() => {
          dismiss(true);
          try {
            sessionStorage.setItem("holiday-hidden", offer.code);
          } catch {}
        }}
      >
        <X size={16} />
      </button>
    </div>
  );
}
function Pine() {
  return (
    <svg
      className="mPine"
      aria-hidden
      viewBox="0 0 200 150"
      fill="none"
      stroke="currentColor"
    >
      {Array.from({ length: 37 }, (_, i) => (
        <circle
          key={i}
          cx={(i * 109 + 8) % 198}
          cy={(i * 43 + 3) % 149}
          r={i % 4 === 0 ? 1.3 : 0.7}
          stroke="none"
          fill="currentColor"
          opacity={0.25 + (i % 5) * 0.12}
        />
      ))}
      {[0, 1, 2].map((k) => (
        <g key={k} transform={"translate(98 " + (19 + k * 24) + ")"}>
          {Array.from({ length: 12 }, (_, i) => (
            <path
              key={i}
              d={
                "M0 0L" +
                (31 + k * 16 - i * 1.5) +
                " " +
                (40 + k * 9 - i * 1.5) +
                " Q0 " +
                (62 + k * 8 - i * 1.5) +
                " " +
                (-31 - k * 16 + i * 1.5) +
                " " +
                (40 + k * 9 - i * 1.5) +
                "Z"
              }
              strokeWidth=".85"
              opacity={0.24 + i * 0.05}
            />
          ))}
        </g>
      ))}
      <path
        d="M98 4L101 14L111 17L101 20L98 31L95 20L85 17L95 14Z"
        fill="currentColor"
      />
    </svg>
  );
}
function Holiday({ cfg, term }: { cfg: CatalogData; term: Term }) {
  const { offer, left } = useWindow(cfg);
  if (!offer) return null;
  return (
    <div className="mHoliday">
      <Pine />
      <div>
        <div className="mEyebrow">
          <Snowflake size={16} /> CHRISTMAS OFFER
        </div>
        <h2>
          {offer.percent}% off{" "}
          {term === "yearly" ? "your first year" : "your first three months"}
        </h2>
        <p>
          New members · Manual renewal · <b>{offer.code}</b> applied
          automatically
        </p>
      </div>
      <div className="mClock">
        <small>OFFER ENDS IN</small>
        <time dateTime={new Date(offer.end).toISOString()}>{left}</time>
        <small>Through {date(offer.end - 1)} · EAT</small>
      </div>
    </div>
  );
}
function Choice({ term, change }: { term: Term; change: (v: Term) => void }) {
  return (
    <div className="mToggle" role="group" aria-label="Membership period">
      {(["monthly", "yearly"] as const).map((t) => (
        <button key={t} aria-pressed={t === term} onClick={() => change(t)}>
          {t === "monthly" ? "Monthly" : "Yearly"}
        </button>
      ))}
    </div>
  );
}
function methods(c: Currency, cfg: CatalogData) {
  if (!cfg.connected) return c === "ETB" ? "Ethiopian birr" : "US dollars";
  if (cfg.available[c]) return "Chapa · " + c;
  return c === "ETB" ? "Telebirr" : "PayPal";
}
function Shell({
  children,
  member,
  pricing = false,
}: {
  children: React.ReactNode;
  member: boolean;
  pricing?: boolean;
}) {
  return (
    <div className="mShell">
      <div className="mNav">
        <Brand />
        <div className="row">
          <Theme />
          <a
            className="secondary"
            href={pricing ? (member ? "/app/billing" : "/login") : "/app"}
          >
            {pricing ? (member ? "My subscription" : "Sign in") : "Workspace"}
            <ArrowUpRight size={16} />
          </a>
        </div>
      </div>
      <div className="mWrap" role="main">
        {children}
      </div>
      <footer
        style={{
          maxWidth: 1120,
          margin: "24px auto 40px",
          padding: "16px 24px 0",
          borderTop: "1px solid var(--line, rgba(128,128,128,0.22))",
          display: "flex",
          flexWrap: "wrap",
          gap: "12px 20px",
          justifyContent: "space-between",
          fontSize: 13,
          opacity: 0.8,
        }}
      >
        <span>
          © {new Date().getFullYear()} Prysm · Informational market analysis
        </span>
        <span style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
          <a href="/privacy">Privacy Policy</a>
          <a href="/terms">Terms of Service</a>
          <a href="/disclaimer">Risk Disclaimer</a>
          <a href="/refunds">Refund Policy</a>
        </span>
      </footer>
    </div>
  );
}
export function Plans({
  cfg,
  plan,
  inline = false,
}: {
  cfg: CatalogData;
  plan: Plan | null;
  inline?: boolean;
}) {
  const [term, setTerm] = useState<Term>("monthly"),
    [currency, select] = useState<Currency>("USD");
  const { offer } = useWindow(cfg);
  const Heading = inline ? "h2" : "h1";
  const body = (
    <div className="mPlans">
      <div className="mHeading">
        <Heading>
          Choose your plan<span>.</span>
        </Heading>
        <p>
          Start free. Get more AI questions and chart uploads as your research
          grows.
        </p>
      </div>
      <Holiday cfg={cfg} term={term} />
      <div className="mSwitches">
        <Choice term={term} change={setTerm} />
        <div className="mToggle" role="group" aria-label="Payment currency">
          <button
            aria-pressed={currency === "USD"}
            onClick={() => select("USD")}
          >
            <Globe2 size={15} />
            USD
          </button>
          <button
            aria-pressed={currency === "ETB"}
            onClick={() => select("ETB")}
          >
            <Landmark size={15} />
            ETB
          </button>
        </div>
      </div>
      <div className="mCards">
        {plans.map((name, i) => {
          const Icon = [Layers3, Zap, Orbit][i],
            q = cfg.products.find(
              (p) =>
                p.plan === name && p.term === term && p.currency === currency,
            );
          const discounted = q && q.discount && (!cfg.offer || offer);
          const cost = q ? (discounted ? q.amount : q.base) : 0;
          const current = plan === name;
          return (
            <article key={name} className={"mTier mTier" + i}>
              <div className="mBetween">
                <h2>
                  <Icon size={21} />
                  {name}
                </h2>
                {current ? (
                  <small>Current plan</small>
                ) : i === 1 ? (
                  <small>Recommended</small>
                ) : null}
              </div>
              <p>
                {
                  [
                    "For everyday market checks",
                    "For regular chart research",
                    "For high-volume research",
                  ][i]
                }
              </p>
              <div className="mOld">
                {!!discounted && q && (
                  <>
                    <del>{price(q.base, currency)}</del>
                    <b>−{q.discount}%</b>
                  </>
                )}
              </div>
              <div className="mPrice">
                <strong>{price(cost, currency)}</strong>
                <span>/ {term === "yearly" ? "year" : "month"}</span>
              </div>
              <p className="mRenew">
                {q
                  ? discounted
                    ? (term === "yearly"
                        ? "First year"
                        : "For " +
                          q.cycles +
                          (q.cycles === 1 ? " month" : " months")) +
                      ", then " +
                      price(q.base, currency) +
                      "/" +
                      (term === "yearly" ? "yr" : "mo")
                    : "Manual renewal · No auto-charge"
                  : "No payment details needed"}
              </p>
              <ul>
                {[
                  cfg.tiers[name].messages + " AI questions per day",
                  cfg.tiers[name].images + " chart uploads per day",
                  "Market quotes and daily charts",
                  "Watchlists and notes",
                ].map((feature, j) => (
                  <li key={feature}>
                    <Check size={15} />
                    {j < 2 ? <strong>{feature}</strong> : feature}
                  </li>
                ))}
              </ul>
              <a
                className={i === 1 ? "primary" : "secondary"}
                href={
                  q
                    ? current
                      ? "/app/billing"
                      : link(q)
                    : plan
                      ? "/app"
                      : "/signup"
                }
              >
                {q
                  ? current
                    ? "Manage plan"
                    : (cfg.connected ? "Choose " : "View ") + name
                  : plan
                    ? "Open workspace"
                    : "Start free"}
                <ArrowRight size={16} />
              </a>
            </article>
          );
        })}
      </div>
      <div className="mMethods">
        <span>
          <Landmark size={17} />
          {methods("ETB", cfg)}
        </span>
        <span>
          <CreditCard size={18} />
          {methods("USD", cfg)}
        </span>
      </div>
      <p className="mFine">
        <ShieldCheck size={16} />
        {cfg.available[currency]
          ? "Chapa verifies each payment. Available methods depend on your region."
          : cfg.connected
            ? "Direct transfers are reviewed manually. Keep your receipt."
            : "Checkout is paused. You can compare prices and use the Free plan."}
      </p>
    </div>
  );
  return inline ? (
    body
  ) : (
    <Shell pricing member={!!plan}>
      {body}
    </Shell>
  );
}
type BillProps = {
  initial: DashboardData;
  passkey: boolean;
  used: { messages: number; images: number } | null;
  owner: string;
  selected?: Paid;
  term: Term;
  currency: Currency;
  reference?: string;
};
export function Billing({
  passkey,
  initial,
  used: serverUsage,
  owner,
  selected,
  term: initialTerm,
  currency: initialCurrency,
  reference,
}: BillProps) {
  const [used, setUsed] = useState(serverUsage);
  useEffect(() => {
    setUsed(serverUsage ?? browserUsage(owner));
  }, [serverUsage, owner]);
  const [receiptEmail, setReceiptEmail] = useState(""),
    [txRef, setTxRef] = useState(""),
    [copied, setCopied] = useState("");
  const [data, update] = useState(initial),
    [term, setTerm] = useState(initialTerm),
    [currency, select] = useState(initialCurrency),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [notice, say] = useState("");
  const { catalog: cfg, account: a, orders } = data,
    { offer } = useWindow(cfg);
  const q = cfg.products.find(
    (p) => p.plan === selected && p.currency === currency && p.term === term,
  );
  const active = orders.find((o) =>
    ["Pending", "Starting", "Review"].includes(o.status),
  );
  const discounted = q && q.discount && (!cfg.offer || offer);
  const total = q ? (discounted ? q.amount : q.base) : 0;
  async function act(action: string, ref?: string) {
    wait(true);
    fail("");
    say("");
    try {
      const r = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          plan: selected,
          term,
          currency,
          amount: total,
          transactionId: action === "manual" ? txRef.trim() : undefined,
          receiptEmail:
            passkey && action === "checkout" ? receiptEmail.trim() : undefined,
          ref,
        }),
      });
      if (r.status === 401) {
        location.assign(
          "/login?next=" +
            encodeURIComponent(location.pathname + location.search),
        );
        return;
      }
      const v = await r.json();
      if (!r.ok) throw Error(v.error || "Please try again.");
      if (v.url) {
        location.assign(v.url);
        return;
      }
      update(v);
      if (action === "manual") {
        setTxRef("");
        say(
          "Receipt submitted for review. Keep reference " +
            v.ref +
            " and do not pay again.",
        );
        return;
      }
      const status = v.orders.find(
        (o: { ref: string }) => o.ref === ref,
      )?.status;
      say(
        status === "Verified"
          ? "Payment verified. See your current plan below."
          : status === "Cancelled" || status === "Failed"
            ? "Payment " + status.toLowerCase() + ". Your plan is unchanged."
            : status === "Review"
              ? "This payment needs a manual review. Keep the reference below and avoid paying again."
              : status === "Reversed"
                ? "This payment was reversed."
                : "Payment has not been verified. If you have paid, check again shortly.",
      );
    } catch (e) {
      fail(e instanceof Error ? e.message : "Check your connection.");
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (
      reference &&
      /^PRY-[0-9A-F]{24}$/.test(reference) &&
      initial.orders.some((o) => o.ref === reference)
    )
      void act("verify", reference);
  }, [reference]);
  const canChoose = !active && q && (!a.until || a.plan === selected);
  return (
    <Shell member>
      <div className="mBilling">
        <a className="mBack row" href={selected ? "/app/billing" : "/pricing"}>
          <ArrowLeft size={15} />
          {selected ? "My subscription" : "Compare plans"}
        </a>
        <div className="mBetween mTitle">
          <h1>
            {canChoose
              ? cfg.connected
                ? "Choose how to pay"
                : "Plan details"
              : "My subscription"}
          </h1>
          <span className="verifiedMark">
            <BadgeCheck size={16} />
            {passkey ? "Passkey verified" : "Email verified"}
          </span>
        </div>
        {!cfg.connected && (
          <div className="mNotice" role="status">
            Checkout and payment history are unavailable. Please don’t send
            money. If you’ve already paid,{" "}
            <a href="mailto:biruk5868@gmail.com">contact support</a> with your
            receipt.
          </div>
        )}
        {error && (
          <div className="mNotice" role="alert">
            {error}
          </div>
        )}
        {notice && (
          <div className="mNotice" role="status">
            {notice}
          </div>
        )}
        {canChoose ? (
          <div className="mGrid">
            <div className="mBox">
              <h2>{cfg.connected ? "Payment region" : "Currency"}</h2>
              {(["ETB", "USD"] as const).map((c) => {
                const Icon = c === "ETB" ? WalletCards : CreditCard;
                return (
                  <button
                    className="mRoute"
                    key={c}
                    aria-pressed={currency === c}
                    onClick={() => select(c)}
                  >
                    <Icon size={23} />
                    <span>
                      <strong>
                        {c === "ETB" ? "Ethiopia · ETB" : "International · USD"}
                      </strong>
                      <small>{methods(c, cfg)}</small>
                    </span>
                    <i />
                  </button>
                );
              })}
              {cfg.connected &&
                (cfg.available[currency] ? (
                  <p>
                    Complete checkout on Chapa. Return here to check your
                    payment status.
                  </p>
                ) : (
                  <>
                    <p>
                      {currency === "ETB"
                        ? "Scan the Telebirr QR code below or transfer directly to 0909005450, then submit your Telebirr transaction ID for verification."
                        : "Send the exact USD total to biruk5868@gmail.com via PayPal, then submit your PayPal transaction ID for verification."}
                    </p>
                    {currency === "ETB" ? (
                      <div
                        style={{
                          marginTop: 12,
                          padding: 16,
                          borderRadius: 12,
                          border:
                            "1px solid var(--line, rgba(128,128,128,0.25))",
                          textAlign: "center",
                        }}
                      >
                        <img
                          src="/telebirr-qr.jpg"
                          alt="Telebirr QR code for 0909005450"
                          style={{
                            width: "100%",
                            maxWidth: 260,
                            height: "auto",
                            borderRadius: 10,
                            display: "block",
                            margin: "0 auto 12px",
                          }}
                        />
                        <div style={{ fontWeight: 600, fontSize: 16 }}>
                          Telebirr: 0909005450
                        </div>
                        <button
                          type="button"
                          className="secondary"
                          style={{ marginTop: 8 }}
                          onClick={() => {
                            navigator.clipboard?.writeText("0909005450");
                            setCopied("telebirr");
                            setTimeout(() => setCopied(""), 2000);
                          }}
                        >
                          {copied === "telebirr"
                            ? "Copied number"
                            : "Copy 0909005450"}
                        </button>
                      </div>
                    ) : (
                      <div
                        style={{
                          marginTop: 12,
                          padding: 16,
                          borderRadius: 12,
                          border:
                            "1px solid var(--line, rgba(128,128,128,0.25))",
                        }}
                      >
                        <div style={{ fontSize: 13, opacity: 0.75 }}>
                          PayPal receiving account (International · USD)
                        </div>
                        <div
                          style={{
                            fontWeight: 600,
                            fontSize: 16,
                            marginTop: 4,
                          }}
                        >
                          biruk5868@gmail.com
                        </div>
                        <div
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            gap: 8,
                            marginTop: 10,
                          }}
                        >
                          <button
                            type="button"
                            className="secondary"
                            onClick={() => {
                              navigator.clipboard?.writeText(
                                "biruk5868@gmail.com",
                              );
                              setCopied("paypal");
                              setTimeout(() => setCopied(""), 2000);
                            }}
                          >
                            {copied === "paypal"
                              ? "Copied email"
                              : "Copy PayPal email"}
                          </button>
                          <a
                            className="secondary"
                            href="https://www.paypal.com/myaccount/transfer/homepage/pay"
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Open PayPal
                            <ArrowUpRight size={15} />
                          </a>
                        </div>
                      </div>
                    )}
                  </>
                ))}
              <div className="mSecurity">
                <LockKeyhole size={17} />
                <span>
                  Prysm never asks for your PIN, card number or bank
                  verification code.
                </span>
              </div>
            </div>
            <div className="mBox">
              <div className="mBetween">
                <h2>Prysm {q.plan}</h2>
                <Choice term={term} change={setTerm} />
              </div>
              <div className="mBetween">
                <span>Standard price</span>
                <b>{price(q.base, currency)}</b>
              </div>
              {!!discounted && (
                <div className="mBetween mSaving">
                  <span>
                    <Snowflake size={15} />
                    PRYSMXMAS · {q.discount}%
                  </span>
                  <b>−{price(q.base - total, currency)}</b>
                </div>
              )}
              <div className="mBetween mTotal">
                <strong>{cfg.connected ? "Total due" : "Plan price"}</strong>
                <b>{price(total, currency)}</b>
              </div>
              <p>
                {!!discounted && (
                  <>
                    Discount for {q.cycles}{" "}
                    {term === "yearly"
                      ? "year"
                      : q.cycles === 1
                        ? "month"
                        : "months"}
                    , then {price(q.base, currency)} per{" "}
                    {term === "yearly" ? "year" : "month"}.{" "}
                  </>
                )}
                Renew manually. No automatic charges.
              </p>
              {!cfg.connected ? (
                <a className="secondary" href="/app">
                  Back to workspace
                </a>
              ) : cfg.available[currency] ? (
                <form
                  className="receiptForm"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!busy) void act("checkout");
                  }}
                >
                  {passkey && (
                    <label>
                      Receipt email
                      <input
                        type="email"
                        autoComplete="email"
                        required
                        maxLength={254}
                        placeholder="you@example.com"
                        value={receiptEmail}
                        onChange={(e) => setReceiptEmail(e.target.value)}
                      />
                      <small>
                        Chapa sends the receipt here. Your plan stays with this
                        passkey.
                      </small>
                    </label>
                  )}
                  <button type="submit" disabled={busy} className="primary">
                    {busy ? "Opening checkout…" : "Continue to Chapa"}
                    <ArrowUpRight size={17} />
                  </button>
                </form>
              ) : (
                <form
                  className="receiptForm"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!busy && txRef.trim()) void act("manual");
                  }}
                >
                  <label>
                    {currency === "ETB"
                      ? "Telebirr transaction ID"
                      : "PayPal transaction ID"}
                    <input
                      type="text"
                      required
                      minLength={6}
                      maxLength={64}
                      placeholder={
                        currency === "ETB"
                          ? "e.g. BL74K92X1A"
                          : "e.g. 9AB12345CD678901E"
                      }
                      value={txRef}
                      onChange={(e) => setTxRef(e.target.value)}
                    />
                    <small>
                      After paying {price(total, currency)} to{" "}
                      {currency === "ETB"
                        ? "0909005450 (Telebirr)"
                        : "biruk5868@gmail.com (PayPal)"}
                      , paste your receipt reference here.
                    </small>
                  </label>
                  <button type="submit" disabled={busy} className="primary">
                    {busy ? "Submitting…" : "Submit payment for verification"}
                    <ArrowRight size={16} />
                  </button>
                  <small
                    style={{ display: "block", marginTop: 8, opacity: 0.75 }}
                  >
                    By submitting, you agree to our <a href="/terms">Terms</a>,{" "}
                    <a href="/privacy">Privacy Policy</a>, and{" "}
                    <a href="/refunds">Refund Policy</a>.
                  </small>
                </form>
              )}
            </div>
          </div>
        ) : (
          <>
            {selected && !active && a.until && a.plan !== selected && (
              <div className="mNotice">
                You can switch plans after {date(a.until)}. Your current
                membership stays active until then.
              </div>
            )}
            {active && (
              <div className="mBox">
                <h2>
                  <Clock3 size={20} /> Awaiting payment verification
                </h2>
                <p>
                  {active.plan} · {price(active.amount, active.currency)} ·{" "}
                  {active.ref}
                </p>
                <p>
                  If you’ve already paid, check the status here before making
                  another payment.
                </p>
                {active.status === "Review" ? (
                  <a className="secondary" href="/app/billing">
                    Refresh review status
                  </a>
                ) : (
                  <div className="mActions">
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() => act("verify", active.ref)}
                    >
                      <RefreshCw size={16} />
                      {busy ? "Checking…" : "Check payment"}
                    </button>
                    {active.status === "Pending" && (
                      <button
                        className="secondary"
                        disabled={busy}
                        onClick={() => act("resume", active.ref)}
                      >
                        Resume checkout
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
            <div className="mGrid">
              <div className="mBox mCurrent">
                <div className="mEyebrow">CURRENT PLAN</div>
                <h2>
                  {data.accountUnavailable
                    ? "Plan unavailable"
                    : "Prysm " + a.plan}
                </h2>
                <p>
                  {data.accountUnavailable
                    ? "Please check again later."
                    : a.until
                      ? "Access through " + date(a.until) + " · Manual renewal"
                      : "Free access with no expiry"}
                </p>
                {a.method && (
                  <div className="mSaving">
                    <ShieldCheck size={16} />
                    {a.method} · Payment verified
                  </div>
                )}
                {!active && !data.accountUnavailable && (
                  <a
                    className="primary"
                    href={
                      a.until
                        ? "/app/billing?plan=" +
                          a.plan +
                          "&term=" +
                          a.term +
                          "&currency=" +
                          a.currency
                        : "/pricing"
                    }
                  >
                    {a.until ? "Renew membership" : "Explore Pro & Elite"}
                    <ArrowRight size={16} />
                  </a>
                )}
              </div>
              <div className="mBox">
                <h2>Usage today</h2>
                {(["messages", "images"] as const).map((kind) => {
                  const label =
                    kind === "messages" ? "AI questions" : "Chart uploads";
                  return (
                    <div className="mMeter" key={kind}>
                      <div className="mBetween">
                        <span>{label}</span>
                        <b>
                          {used?.[kind] ?? "—"} / {a.limits[kind]}
                        </b>
                      </div>
                      <progress
                        value={used?.[kind] ?? 0}
                        max={a.limits[kind]}
                        aria-label={label + " used today"}
                      />
                    </div>
                  );
                })}
                <small>
                  {!used
                    ? "Counts unavailable"
                    : (serverUsage ? "" : "This browser only · ") +
                      "Resets at midnight UTC"}
                </small>
              </div>
            </div>
            <div className="mBox">
              <h2>
                <ReceiptText size={20} /> Payment history
              </h2>
              {!cfg.connected ? (
                <p>Payment history can’t be loaded right now.</p>
              ) : !orders.length ? (
                <p>
                  Your verified payments and pending transactions will appear
                  here.
                </p>
              ) : (
                orders.map((o) => (
                  <div key={o.ref} className="mOrder">
                    <div>
                      <b>
                        {o.plan} · {o.method || o.currency}
                      </b>
                      <small>
                        {date(o.created)} · {o.ref}
                      </small>
                    </div>
                    <span>{o.status}</span>
                    <b>{price(o.amount, o.currency)}</b>
                    {o.status === "Expired" && (
                      <button
                        className="quietlink"
                        disabled={busy}
                        onClick={() => act("verify", o.ref)}
                      >
                        Check status
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </Shell>
  );
}
