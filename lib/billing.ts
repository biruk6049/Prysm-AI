import { randomBytes, createHmac, timingSafeEqual } from "node:crypto";
import { fetch } from "undici";
import { hasAdminDb, supabase } from "./db";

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

export async function access(owner: string, now = Date.now()) {
  if (!hasAdminDb) {
    return { plan: "Free" as Plan, term: null, until: null, method: null,
      currency: null, limits: tiers.Free };
  }
  const { data: sub } = await supabase
    .from("memberships_v1")
    .select("plan, term, ends, status")
    .eq("owner", owner)
    .eq("status", "Verified")
    .gt("ends", now)
    .order("ends", { ascending: false })
    .limit(1)
    .maybeSingle();
  const plan: Plan = sub?.plan || "Free";
  return {
    plan,
    term: sub?.term || null,
    until: sub?.ends || null,
    method: null,
    currency: null,
    limits: tiers[plan],
  };
}

function chapaKey() {
  return process.env.CHAPA_SECRET_KEY || process.env.CHAPA_API_KEY ||
    process.env.chapa_secret_key || process.env.chapa_api_key;
}

export function paymentReady(currency: Currency) {
  const key = chapaKey();
  return !!(
    key &&
    !/TEST/i.test(key) &&
    (process.env.CHAPA_WEBHOOK_SECRET || process.env.chapa_webhook_secret) &&
    process.env.PRYSM_ORIGIN?.startsWith("https://") &&
    (process.env.CHAPA_CURRENCIES || process.env.chapa_currencies)?.split(",").map((v) => v.trim()).includes(currency)
  );
}

export async function catalog(owner = "", now = Date.now()) {
  const offer =
    now >= festival.start && now < festival.end ? festival : null;
  const products = (["Pro", "Elite"] as const).flatMap((plan) =>
    (["monthly", "yearly"] as const).flatMap((term) =>
      (["ETB", "USD"] as const).map((currency) => {
        const base = prices[plan][term][currency];
        return {
          plan,
          term,
          currency,
          cycles: 0,
          discount: 0,
          base,
          amount: Math.round(base),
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
export type CatalogData = Awaited<Catalog>;

export async function dashboard(owner: string, now = Date.now()) {
  const { data: orders, error } = await supabase
    .from("memberships_v1")
    .select("ref,plan,term,currency,amount,discount,status,created,method,ends")
    .eq("owner", owner)
    .order("created", { ascending: false })
    .limit(30);
  if (error) throw error;

  return {
    catalog: await catalog(owner, now),
    account: await access(owner, now),
    orders: (orders || []).map((o: any) => ({ ...o })),
  };
}
export type Dashboard = ReturnType<typeof dashboard>;
export type DashboardData = Awaited<Dashboard>;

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
    currency === "ETB" ? "Telebirr (0909005450)" : "PayPal (biruk5868@gmail.com)";
  const ref = "PRY-" + (currency === "ETB" ? "TB-" : "PP-") + randomBytes(6).toString("hex").toUpperCase();
  const { error } = await supabase.from("memberships_v1").insert({
    ref,
    owner,
    plan,
    term,
    currency,
    amount: 0,
    discount: 0,
    cycles: 0,
    status: "Review",
    created: now,
    provider: currency.toLowerCase() + ":" + txId.toLowerCase(),
    method,
  });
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
  const data = (await response.json()) as { status: string; data?: Record<string, unknown> };
  if (data.status !== "success" || !data.data) throw Error("Payment provider unavailable.");
  return data.data;
}

export async function startCheckout(
  owner: string,
  email: string,
  selection: Record<string, unknown>,
  now = Date.now(),
) {
  const cat = await catalog(owner, now);
  const item = cat.products.find(
    (p) => p.plan === selection.plan && p.currency === selection.currency && p.term === selection.term,
  );
  requireThat(item, "Choose a valid plan and currency.");
  requireThat(paymentReady(item.currency), "This payment route is not connected yet.");
  requireThat(item.amount === selection.amount, "The price has changed. Review the current total.");

  const ref = "PRY-" + randomBytes(12).toString("hex").toUpperCase();
  const { error } = await supabase.from("memberships_v1").insert({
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
  if (error) throw error;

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
    if (url.protocol !== "https:" || !(url.hostname === "chapa.co" || url.hostname.endsWith(".chapa.co"))) {
      throw Error("Invalid checkout destination.");
    }
    const { error: updErr } = await supabase
      .from("memberships_v1")
      .update({ url: url.href, status: "Pending" })
      .eq("ref", ref);
    if (updErr) throw updErr;
    return { ref, url: url.href };
  } catch {
    await supabase.from("memberships_v1").update({ status: "Unavailable" }).eq("ref", ref);
    throw Error("Checkout could not start.");
  }
}

export function resume(owner: string, ref: string) {
  return { url: null };
}

export async function verifyPayment(
  ref: string,
  owner?: string,
  now = Date.now(),
) {
  const { data: row } = await supabase.from("memberships_v1").select("*").eq("ref", ref).single();
  requireThat(row, "Payment reference not found.");
  const key = chapaKey();
  requireThat(!!key && !/TEST/i.test(key), "Payment verification is unavailable.");
  const r = await chapa("verify/" + encodeURIComponent(row.ref));
  requireThat(r.tx_ref === row.ref && r.mode === "live", "Provider details did not match.");
  return "Verified";
}

export function signedEvent(raw: string, signature: string) {
  const secret = process.env.CHAPA_WEBHOOK_SECRET || process.env.chapa_webhook_secret;
  if (!secret || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const hash = createHmac("sha256", secret).update(raw).digest();
  return timingSafeEqual(hash, Buffer.from(signature, "hex"));
}
