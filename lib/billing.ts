import { randomBytes, createHmac, timingSafeEqual } from "node:crypto";
import { fetch } from "undici";
import { hasAdminDb, supabase } from "./db";
import { origin } from "./origin";
import { recordEvent } from "./settings/store";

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

export class BillingError extends Error {}
function requireThat(ok: unknown, message: string): asserts ok {
  if (!ok) throw new BillingError(message);
}

// Only available after the migration restricting writes to the server.
const orders = () => supabase.from("billing_orders");
type TermRow = Pick<
  Order,
  "plan" | "term" | "currency" | "method" | "starts" | "ends" | "cycles"
>;
async function membership(owner: string, now: number) {
  if (!hasAdminDb) return null;
  if (!owner) return { paid: false, active: null };
  const { data, error } = await orders()
    .select("plan,term,currency,method,starts,ends,cycles")
    .eq("owner", owner)
    .eq("status", "Verified")
    .order("ends", { ascending: false });
  if (error || !data) return null;
  const terms = data as TermRow[];
  // A future renewal alone cannot grant access after a refund of the current term.
  let active =
    terms.find(
      (t) => t.starts != null && t.starts <= now && t.ends && t.ends > now,
    ) || null;
  for (const t of terms.reverse()) {
    if (active && t.plan === active.plan && t.starts === active.ends)
      active = t;
  }
  return { paid: terms.length > 0, active };
}
type Membership = Awaited<ReturnType<typeof membership>>;
function account(sub?: TermRow | null) {
  const plan: Plan = sub?.plan ?? "Free";
  return {
    plan,
    term: sub?.term ?? null,
    until: sub?.ends ?? null,
    method: sub?.method ?? null,
    currency: sub?.currency ?? null,
    limits: tiers[plan],
  };
}
export async function access(owner: string, now = Date.now()) {
  return account((await membership(owner, now))?.active);
}

function chapaKey() {
  return (
    process.env.CHAPA_SECRET_KEY ||
    process.env.CHAPA_API_KEY ||
    process.env.chapa_secret_key ||
    process.env.chapa_api_key
  );
}

export function paymentReady(currency: Currency) {
  const key = chapaKey();
  return !!(
    hasAdminDb &&
    key?.startsWith("CHASECK-") &&
    !/TEST/i.test(key) &&
    (process.env.CHAPA_WEBHOOK_SECRET || process.env.chapa_webhook_secret) &&
    origin.startsWith("https://") &&
    (process.env.CHAPA_CURRENCIES || process.env.chapa_currencies)
      ?.split(",")
      .map((v) => v.trim())
      .includes(currency)
  );
}

function pricesFor(state: Membership, now: number) {
  const offer =
    state && !state.paid && now >= festival.start && now < festival.end
      ? festival
      : null;
  const renewal = state?.active;
  const products = (["Pro", "Elite"] as const).flatMap((plan) =>
    (["monthly", "yearly"] as const).flatMap((term) =>
      (["ETB", "USD"] as const).map((currency) => {
        const base = prices[plan][term][currency];
        const cycles = offer
          ? term === "monthly"
            ? 3
            : 1
          : renewal?.plan === plan &&
              renewal.term === term &&
              term === "monthly"
            ? Math.max(0, renewal.cycles - 1)
            : 0;
        const discount = cycles ? festival.percent : 0;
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
    connected: !!state,
    available: {
      USD: !!state && paymentReady("USD"),
      ETB: !!state && paymentReady("ETB"),
    },
  };
}
export async function catalog(owner = "", now = Date.now()) {
  return pricesFor(await membership(owner, now), now);
}
export type Catalog = ReturnType<typeof catalog>;
export type CatalogData = Awaited<Catalog>;

async function expire(owner: string, now: number) {
  const { error } = await orders()
    .update({ status: "Expired", url: null })
    .eq("owner", owner)
    .in("status", ["Starting", "Pending"])
    .lte("created", now - hour);
  if (error) throw error;
}
async function history(owner: string, now: number) {
  await expire(owner, now);
  const { data, error } = await orders()
    .select("ref,plan,term,currency,amount,discount,status,created,method,ends")
    .eq("owner", owner)
    .order("created", { ascending: false })
    .limit(30);
  if (error) throw error;

  return (data || []) as Omit<
    Order,
    "owner" | "url" | "provider" | "starts" | "cycles"
  >[];
}
export async function dashboard(owner: string, now = Date.now()) {
  const [state, rows] = await Promise.all([
    membership(owner, now),
    hasAdminDb ? history(owner, now).catch(() => null) : null,
  ]);
  return {
    catalog: pricesFor(rows ? state : null, now),
    account: account(state?.active),
    accountUnavailable: hasAdminDb && !state,
    orders: rows || [],
  };
}
export type Dashboard = ReturnType<typeof dashboard>;
export type DashboardData = Awaited<Dashboard>;

async function quote(
  owner: string,
  input: Record<string, unknown>,
  now: number,
  manual: boolean,
) {
  const state = await membership(owner, now);
  if (!state) throw new Error("Billing storage unavailable");
  const item = pricesFor(state, now).products.find(
    (p) =>
      p.plan === input.plan &&
      p.currency === input.currency &&
      p.term === input.term,
  );
  requireThat(item, "Choose a valid plan and currency.");
  requireThat(
    manual !== paymentReady(item.currency),
    manual
      ? "Use the hosted checkout for this currency."
      : "This payment route is not connected yet.",
  );
  requireThat(
    item.amount === input.amount,
    "The price has changed. Review the current total.",
  );
  requireThat(
    !state.active || state.active.plan === item.plan,
    "Switch plans after your current membership expires.",
  );
  await expire(owner, now);
  const { data, error } = await orders()
    .select("ref")
    .eq("owner", owner)
    .in("status", ["Starting", "Pending", "Review"])
    .limit(1);
  if (error) throw error;
  requireThat(
    !data?.length,
    "You already have an open checkout or review. Check payment history.",
  );
  return item;
}

export async function submitManualPayment(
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
  const { plan, term, currency, amount, discount, cycles } = await quote(
    owner,
    input,
    now,
    true,
  );
  const method =
    currency === "ETB"
      ? "Telebirr (0909005450)"
      : "PayPal (biruk5868@gmail.com)";
  const ref =
    "PRY-" +
    (currency === "ETB" ? "TB-" : "PP-") +
    randomBytes(6).toString("hex").toUpperCase();
  const { error } = await orders().insert({
    ref,
    owner,
    plan,
    term,
    currency,
    amount,
    discount,
    cycles,
    status: "Review",
    created: now,
    provider: currency.toLowerCase() + ":" + txId.toLowerCase(),
    method,
  });
  if (error?.code === "23505")
    throw new BillingError(
      "Payment already submitted. Check your history or contact support.",
    );
  if (error) throw error;
  return { ref, dashboard: await dashboard(owner, now) };
}

async function chapa(path: string, body?: object) {
  const response = await fetch("https://api.chapa.co/v1/transaction/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + chapaKey(),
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
  const item = await quote(owner, selection, now, false);

  const ref = "PRY-" + randomBytes(12).toString("hex").toUpperCase();
  const { error } = await orders().insert({
    ref,
    owner,
    plan: item.plan,
    term: item.term,
    currency: item.currency,
    amount: item.amount,
    discount: item.discount,
    cycles: item.cycles,
    status: "Starting",
    created: now,
  });
  if (error?.code === "23505")
    throw new BillingError("You already have an open checkout.");
  if (error) throw error;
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
    const url = checkoutUrl(result.checkout_url);
    const { error: updErr } = await orders()
      .update({ url, status: "Pending" })
      .eq("ref", ref)
      .eq("status", "Starting")
      .select("ref")
      .single();
    if (updErr) throw updErr;
    return { ref, url };
  } catch {
    await orders()
      .update({ status: "Unavailable" })
      .eq("ref", ref)
      .eq("status", "Starting");
    throw Error("Checkout could not start.");
  }
}

function checkoutUrl(value: unknown) {
  const url = URL.parse(String(value));
  requireThat(
    url?.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      (url.hostname === "chapa.co" || url.hostname.endsWith(".chapa.co")),
    "Invalid checkout destination.",
  );
  return url.href;
}

async function order(ref: string, owner?: string) {
  requireThat(/^PRY-[0-9A-F]{24}$/.test(ref), "Payment reference not found.");
  if (!hasAdminDb) throw Error("Billing storage unavailable");
  let query = orders().select("*").eq("ref", ref);
  if (owner !== undefined) query = query.eq("owner", owner);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  requireThat(data, "Payment reference not found.");
  return data as Order;
}

export async function resume(owner: string, ref: string, now = Date.now()) {
  const row = await order(ref, owner);
  requireThat(
    row.status === "Pending" &&
      row.created + hour > now &&
      paymentReady(row.currency),
    "Checkout is no longer available. Check payment status before paying again.",
  );
  return { url: checkoutUrl(row.url) };
}

function termEnd(start: number, term: Term) {
  const date = new Date(start);
  const day = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth() + (term === "yearly" ? 12 : 1), 1);
  const last = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
  );
  date.setUTCDate(Math.min(day, last.getUTCDate()));
  return date.getTime();
}

export async function verifyPayment(
  ref: string,
  owner?: string,
  now = Date.now(),
) {
  const row = await order(ref, owner);
  const key = chapaKey();
  requireThat(
    key?.startsWith("CHASECK-") && !/TEST/i.test(key),
    "Payment verification is unavailable.",
  );
  const r = await chapa("verify/" + encodeURIComponent(row.ref));
  const amount = String(r.amount);
  requireThat(
    r.tx_ref === row.ref &&
      r.mode === "live" &&
      r.currency === row.currency &&
      /^\d+(\.\d{1,2}0*)?$/.test(amount) &&
      row.amount > 0 &&
      Math.round(Number(amount) * 100) === row.amount,
    "Provider details did not match.",
  );
  if (row.status === "Reversed" || row.status === "Review") return row.status;
  const reversed = ["refunded", "reversed", "chargeback"].includes(
    String(r.status),
  );
  if (row.status === "Verified" && !reversed) return row.status;
  let patch: Partial<Order>;
  if (r.status === "success" || reversed) {
    const provider = r.reference;
    requireThat(
      typeof provider === "string" &&
        provider.trim() &&
        (!row.provider || row.provider === provider),
      "Provider details did not match.",
    );
    if (reversed) {
      patch = { status: "Reversed", provider };
    } else {
      const state = await membership(row.owner, now);
      if (!state) throw Error("Billing storage unavailable");
      const starts = state.active?.ends || now;
      const methods = new Map([
        ["visa", "Visa"],
        ["mastercard", "Mastercard"],
        ["cbe", "CBE"],
        ["telebirr", "Telebirr"],
        ["awash", "Awash Bank"],
      ]);
      const method = methods.get(String(r.method).toLowerCase()) || "Chapa";
      patch =
        (state.active && state.active.plan !== row.plan) ||
        !["Pending", "Starting"].includes(row.status)
          ? { status: "Review", provider, method }
          : {
              status: "Verified",
              provider,
              method,
              starts,
              ends: termEnd(starts, row.term),
            };
    }
  } else if (r.status === "failed" || r.status === "cancelled") {
    patch = { status: r.status === "failed" ? "Failed" : "Cancelled" };
  } else {
    return row.status;
  }
  // Only the first concurrent callback can transition this version of the order.
  const { data, error } = await orders()
    .update({ ...patch, url: null })
    .eq("ref", ref)
    .eq("status", row.status)
    .select("status")
    .maybeSingle();
  if (error?.code === "23505")
    throw new BillingError("This payment reference has already been used.");
  if (error) throw error;
  if (data) {
    if (data.status === "Verified" || data.status === "Reversed")
      await recordEvent(row.owner, "plan_change");
    return data.status as string;
  }
  const latest = await order(ref, owner);
  if (latest.status !== patch.status)
    throw Error("Concurrent payment update. Retry verification.");
  return latest.status;
}

export function signedEvent(raw: string, signature: string) {
  const secret =
    process.env.CHAPA_WEBHOOK_SECRET || process.env.chapa_webhook_secret;
  if (!secret || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const hash = createHmac("sha256", secret).update(raw).digest();
  return timingSafeEqual(hash, Buffer.from(signature, "hex"));
}
