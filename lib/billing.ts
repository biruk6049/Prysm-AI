import { DatabaseSync } from "node:sqlite";
import { randomBytes, createHmac, timingSafeEqual } from "node:crypto";
import { fetch } from "undici";

export const tiers = {
  Free: { messages: 60, images: 10 },
  Pro: { messages: 150, images: 30 },
  Elite: { messages: 300, images: 60 },
};
export type Plan = keyof typeof tiers;
export type Paid = Exclude<Plan, "Free">;
export type Term = "monthly" | "yearly";
export type Currency = "ETB" | "USD";
const prices = {
  Pro: {
    monthly: { USD: 1900, ETB: 190000 },
    yearly: { USD: 18000, ETB: 1800000 },
  },
  Elite: {
    monthly: { USD: 4900, ETB: 490000 },
    yearly: { USD: 47000, ETB: 4700000 },
  },
};
const festival = {
  code: "PRYSMXMAS",
  percent: 30,
  start: Date.parse("2026-12-23T00:00:00+03:00"),
  end: Date.parse("2027-01-07T00:00:00+03:00"),
};
type Order = {
  ref: string;
  owner: string;
  plan: Paid;
  term: Term;
  currency: Currency;
  amount: number;
  discount: number;
  cycles: number;
  status: string;
  created: number;
  provider: string | null;
  method: string | null;
  url: string | null;
  starts: number | null;
  ends: number | null;
};
const hour = 3600000;
let conn: DatabaseSync | undefined;
function db() {
  if (conn) return conn;
  const d = new DatabaseSync(process.env.PRYSM_DB || "prysm.sqlite");
  // Kept completely separate from retired test transactions.
  d.exec(
    "PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS memberships_v1(ref TEXT PRIMARY KEY,owner TEXT NOT NULL,plan TEXT NOT NULL,term TEXT NOT NULL,currency TEXT NOT NULL,amount INTEGER NOT NULL,discount INTEGER NOT NULL,cycles INTEGER NOT NULL,status TEXT NOT NULL,created INTEGER NOT NULL,provider TEXT UNIQUE,method TEXT,url TEXT,starts INTEGER,ends INTEGER); CREATE INDEX IF NOT EXISTS memberships_owner ON memberships_v1(owner,created); CREATE UNIQUE INDEX IF NOT EXISTS memberships_open ON memberships_v1(owner) WHERE status IN ('Starting','Pending');",
  );
  return (conn = d);
}
function atomic<T>(fn: () => T) {
  const d = db();
  d.exec("BEGIN IMMEDIATE");
  try {
    const r = fn();
    d.exec("COMMIT");
    return r;
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
}
export class BillingError extends Error {}
function requireThat(ok: unknown, message: string): asserts ok {
  if (!ok) throw new BillingError(message);
}
function current(owner: string, now: number) {
  return db()
    .prepare(
      "SELECT * FROM memberships_v1 WHERE owner=? AND status='Verified' AND ends>? ORDER BY ends DESC LIMIT 1",
    )
    .get(owner, now) as Order | undefined;
}
export function access(owner: string, now = Date.now()) {
  const sub = current(owner, now);
  const plan: Plan = sub?.plan || "Free";
  return {
    plan,
    term: sub?.term || null,
    until: sub?.ends || null,
    method: sub?.method || null,
    currency: sub?.currency || null,
    limits: tiers[plan],
  };
}
function prior(owner: string) {
  return db()
    .prepare(
      "SELECT * FROM memberships_v1 WHERE owner=? AND provider IS NOT NULL ORDER BY ends DESC LIMIT 1",
    )
    .get(owner) as Order | undefined;
}
export function paymentReady(currency: Currency) {
  const key = process.env.CHAPA_SECRET_KEY;
  return !!(
    key &&
    key.startsWith("CHASECK") &&
    !/TEST/i.test(key) &&
    process.env.CHAPA_WEBHOOK_SECRET &&
    process.env.PRYSM_ORIGIN?.startsWith("https://") &&
    process.env.CHAPA_CURRENCIES?.split(",")
      .map((v) => v.trim())
      .includes(currency)
  );
}
export function catalog(owner = "", now = Date.now()) {
  const last = owner ? prior(owner) : undefined;
  const offer =
    !last && now >= festival.start && now < festival.end ? festival : null;
  const products = (["Pro", "Elite"] as const).flatMap((plan) =>
    (["monthly", "yearly"] as const).flatMap((term) =>
      (["ETB", "USD"] as const).map((currency) => {
        const keep =
          last &&
          last.status === "Verified" &&
          last.ends! > now &&
          last.term === term &&
          last.plan === plan &&
          last.cycles > 1;
        const cycles = offer
          ? term === "yearly"
            ? 1
            : 3
          : keep
            ? last.cycles - 1
            : 0;
        const discount = cycles ? festival.percent : 0,
          base = prices[plan][term][currency];
        return {
          plan,
          term,
          currency,
          cycles,
          discount,
          base,
          amount: Math.round((base * (100 - discount)) / 100),
        };
      }),
    ),
  );
  return {
    now,
    offer,
    products,
    tiers,
    available: { USD: paymentReady("USD"), ETB: paymentReady("ETB") },
  };
}
export type Catalog = ReturnType<typeof catalog>;
function expire(owner: string, now: number) {
  db()
    .prepare(
      "UPDATE memberships_v1 SET status='Expired',url=NULL WHERE owner=? AND status IN ('Starting','Pending') AND created<=?",
    )
    .run(owner, now - hour);
}
export function dashboard(owner: string, now = Date.now()) {
  expire(owner, now);
  const orders = db()
    .prepare(
      "SELECT ref,plan,term,currency,amount,discount,status,created,method,ends FROM memberships_v1 WHERE owner=? ORDER BY created DESC LIMIT 30",
    )
    .all(owner) as Pick<
    Order,
    | "ref"
    | "plan"
    | "term"
    | "currency"
    | "amount"
    | "discount"
    | "status"
    | "created"
    | "method"
    | "ends"
  >[];
  return {
    catalog: catalog(owner, now),
    account: access(owner, now),
    orders: orders.map((o) => ({ ...o })),
  };
}
export type Dashboard = ReturnType<typeof dashboard>;
export function submitManualPayment(
  owner: string,
  input: Record<string, unknown>,
  now = Date.now(),
) {
  const txId =
    typeof input.transactionId === "string" ? input.transactionId.trim() : "";
  requireThat(
    /^[A-Za-z0-9._-]{6,64}$/.test(txId),
    "Enter a valid transaction reference ID (6–64 letters, numbers, dashes, or dots).",
  );
  const plan = input.plan,
    term = input.term,
    currency = input.currency;
  requireThat(
    (plan === "Pro" || plan === "Elite") &&
      (term === "monthly" || term === "yearly") &&
      (currency === "ETB" || currency === "USD"),
    "Invalid membership selection.",
  );
  const method =
    currency === "ETB"
      ? "Telebirr (0909005450)"
      : "PayPal (biruk5868@gmail.com)";
  return atomic(() => {
    expire(owner, now);
    const active = current(owner, now);
    requireThat(
      !active || active.plan === plan,
      "You can switch plans after your current membership ends.",
    );
    const item = catalog(owner, now).products.find(
      (p) => p.plan === plan && p.term === term && p.currency === currency,
    );
    requireThat(item && input.amount === item.amount, "Price changed. Refresh and try again.");
    const providerKey = currency.toLowerCase() + ":" + txId.toLowerCase();
    const dup = db()
      .prepare("SELECT 1 FROM memberships_v1 WHERE provider=?")
      .get(providerKey);
    requireThat(
      !dup,
      "This transaction reference has already been submitted.",
    );
    const ref =
      "PRY-" +
      (currency === "ETB" ? "TB-" : "PP-") +
      randomBytes(6).toString("hex").toUpperCase();
    db()
      .prepare(
        "INSERT INTO memberships_v1(ref,owner,plan,term,currency,amount,discount,cycles,status,created,provider,method,url,starts,ends) VALUES(?,?,?,?,?,?,?,?,'Review',?,?,?,NULL,NULL,NULL)",
      )
      .run(
        ref,
        owner,
        item.plan,
        item.term,
        item.currency,
        item.amount,
        item.discount,
        item.cycles,
        now,
        providerKey,
        method,
      );
    return { ref, dashboard: dashboard(owner, now) };
  });
}
function order(ref: string, owner?: string) {
  const row = db()
    .prepare("SELECT * FROM memberships_v1 WHERE ref=?")
    .get(ref) as Order | undefined;
  requireThat(
    row && (!owner || row.owner === owner),
    "Payment reference not found.",
  );
  return row;
}
async function chapa(path: string, body?: object) {
  const response = await fetch("https://api.chapa.co/v1/transaction/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + process.env.CHAPA_SECRET_KEY,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(12000),
    redirect: "error",
  });
  if (!response.ok) throw Error("Payment verification unavailable.");
  const data = (await response.json()) as {
    status: string;
    data?: Record<string, unknown>;
  };
  if (data.status !== "success" || !data.data)
    throw Error("Payment provider unavailable.");
  return data.data;
}
export async function startCheckout(
  owner: string,
  email: string,
  selection: Record<string, unknown>,
  now = Date.now(),
) {
  const { ref, item } = atomic(() => {
    const item = catalog(owner, now).products.find(
      (p) =>
        p.plan === selection.plan &&
        p.currency === selection.currency &&
        p.term === selection.term,
    );
    requireThat(item, "Choose a valid plan and currency.");
    requireThat(
      paymentReady(item.currency),
      "This payment route is not connected yet.",
    );
    requireThat(
      item.amount === selection.amount,
      "The price has changed. Review the current total.",
    );
    const sub = current(owner, now);
    requireThat(
      !sub || sub.plan === item.plan,
      "Switch plans when your current membership ends.",
    );
    expire(owner, now);
    requireThat(
      !db()
        .prepare(
          "SELECT 1 FROM memberships_v1 WHERE owner=? AND status IN ('Pending','Starting')",
        )
        .get(owner),
      "You have an open checkout. Check its status before trying again.",
    );
    const ref = "PRY-" + randomBytes(12).toString("hex").toUpperCase();
    db()
      .prepare(
        "INSERT INTO memberships_v1(ref,owner,plan,term,currency,amount,discount,cycles,status,created) VALUES(?,?,?,?,?,?,?,?,'Starting',?)",
      )
      .run(
        ref,
        owner,
        item.plan,
        item.term,
        item.currency,
        item.amount,
        item.discount,
        item.cycles,
        now,
      );
    return { ref, item };
  });
  const origin = process.env.PRYSM_ORIGIN!;
  try {
    const result = await chapa("initialize", {
      amount: (item.amount / 100).toFixed(2),
      currency: item.currency,
      email,
      tx_ref: ref,
      callback_url: origin + "/api/webhooks/chapa?ref=" + ref,
      return_url: origin + "/app/billing?ref=" + ref,
      customization: {
        title: "Prysm " + item.plan,
        description: item.plan + " " + item.term + " membership",
      },
    });
    const url = new URL(String(result.checkout_url));
    if (
      url.protocol !== "https:" ||
      !(url.hostname === "chapa.co" || url.hostname.endsWith(".chapa.co")) ||
      url.username ||
      url.password ||
      url.port
    )
      throw Error("Invalid checkout destination.");
    db()
      .prepare(
        "UPDATE memberships_v1 SET url=?,status='Pending' WHERE ref=? AND status='Starting'",
      )
      .run(url.href, ref);
    return { ref, url: url.href };
  } catch {
    db()
      .prepare(
        "UPDATE memberships_v1 SET status='Unavailable' WHERE ref=? AND status='Starting'",
      )
      .run(ref);
    throw Error("Checkout could not start.");
  }
}
export function resume(owner: string, ref: string) {
  expire(owner, Date.now());
  const row = order(ref, owner);
  requireThat(
    row.status === "Pending" && row.url && paymentReady(row.currency),
    "This payment link is no longer open.",
  );
  return row.url;
}
function minor(value: unknown) {
  const v = String(value);
  if (!/^\d{1,10}(\.\d{1,2}0*)?$/.test(v)) return -1;
  const [a, b = ""] = v.split(".");
  return Number(a) * 100 + Number((b + "00").slice(0, 2));
}
function method(value: unknown, currency: Currency) {
  const v = String(value || "")
    .replace(/[^a-z]/gi, "")
    .toLowerCase();
  if (v.includes("mastercard")) return "Mastercard";
  if (v.includes("visa")) return "Visa";
  if (v.includes("telebirr")) return "Telebirr";
  if (v.includes("cbebirr")) return "CBE Birr";
  if (v.includes("cbe") || v.includes("commercialbankofethiopia")) return "CBE";
  if (v.includes("awash")) return "Awash Bank";
  if (v.includes("card")) return "Card";
  return "Chapa · " + currency;
}
function periodEnd(start: number, term: Term) {
  const d = new Date(start),
    day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + (term === "monthly" ? 1 : 12));
  const last = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
  ).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.getTime();
}
// A browser redirect or callback can request a check, but cannot establish payment.
export async function verifyPayment(
  ref: string,
  owner?: string,
  now = Date.now(),
) {
  const initial = order(ref, owner);
  requireThat(
    !!process.env.CHAPA_SECRET_KEY &&
      !/TEST/i.test(process.env.CHAPA_SECRET_KEY),
    "Payment verification is unavailable.",
  );
  const r = await chapa("verify/" + encodeURIComponent(initial.ref));
  return atomic(() => {
    const o = order(ref, owner);
    requireThat(
      r.tx_ref === o.ref &&
        r.mode === "live" &&
        r.currency === o.currency &&
        minor(r.amount) === o.amount,
      "Provider details did not match. Access is unchanged.",
    );
    const id = typeof r.reference === "string" ? r.reference.trim() : "";
    if (o.provider)
      requireThat(o.provider === id, "Payment identity mismatch.");
    if (r.status === "refunded" || r.status === "reversed") {
      db()
        .prepare(
          "UPDATE memberships_v1 SET status='Reversed',url=NULL WHERE ref=?",
        )
        .run(ref);
      return "Reversed";
    }
    if (["Verified", "Reversed", "Review"].includes(o.status)) return o.status;
    if (
      ["failed", "cancelled", "canceled", "failed/cancelled"].includes(
        String(r.status),
      )
    ) {
      const status = r.status === "failed" ? "Failed" : "Cancelled";
      db()
        .prepare("UPDATE memberships_v1 SET status=?,url=NULL WHERE ref=?")
        .run(status, ref);
      return status;
    }
    if (r.status !== "success") return o.status;
    requireThat(
      id &&
        id.length < 160 &&
        !db().prepare("SELECT 1 FROM memberships_v1 WHERE provider=?").get(id),
      "Payment reference has already been used.",
    );
    const prev = current(o.owner, now),
      last = prior(o.owner);
    const conflict =
      (prev && prev.plan !== o.plan) ||
      (o.discount &&
        last &&
        !(
          last.status === "Verified" &&
          last.ends! > o.created &&
          last.plan === o.plan &&
          last.term === o.term &&
          last.cycles - 1 === o.cycles
        ));
    const status = conflict ? "Review" : "Verified";
    const starts = prev?.ends || now;
    db()
      .prepare(
        "UPDATE memberships_v1 SET status=?,provider=?,method=?,url=NULL,starts=?,ends=? WHERE ref=?",
      )
      .run(
        status,
        id,
        method(r.method || r.payment_method, o.currency),
        conflict ? null : starts,
        conflict ? null : periodEnd(starts, o.term),
        ref,
      );
    return status;
  });
}
export function signedEvent(raw: string, signature: string) {
  const secret = process.env.CHAPA_WEBHOOK_SECRET;
  if (!secret || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const hash = createHmac("sha256", secret).update(raw).digest();
  return timingSafeEqual(hash, Buffer.from(signature, "hex"));
}
