// Isolated provider contract checks. Network connections and disk persistence disabled.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mock } from "node:test";
import { MockAgent, setGlobalDispatcher } from "undici";
const agent = new MockAgent();
agent.disableNetConnect();
setGlobalDispatcher(agent);
const provider = agent.get("https://api.chapa.co");
for (const k of Object.keys(process.env))
  if (/^chapa_/i.test(k)) delete process.env[k];
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://offline.invalid";
process.env.PRYSM_ORIGIN = "https://example.org";
process.env.SUPABASE_SECRET_KEY = "test-only";
const rows = [];
const changes = [];
let unavailable = false;
mock.method(globalThis, "fetch", async (request, init) => {
  const url = new URL(request.url || request);
  if (url.pathname === "/rest/v1/audit_log") {
    assert.equal(init.method, "POST");
    changes.push(JSON.parse(init.body));
    return new Response(null, { status: 201 });
  }
  assert.equal(
    url.origin + url.pathname,
    "https://offline.invalid/rest/v1/billing_orders",
  );
  if (unavailable)
    return Response.json({ message: "offline" }, { status: 403 });
  const body = init.body && JSON.parse(init.body);
  const duplicate = () => Response.json({ code: "23505" }, { status: 409 });
  if (init.method === "POST") {
    if (body.provider && rows.some((r) => r.provider === body.provider))
      return duplicate();
    rows.push(body);
    return new Response(null, { status: 201 });
  }
  let found = rows.filter((row) =>
    [...url.searchParams].every(([k, filter]) => {
      if (["select", "order", "limit"].includes(k)) return true;
      if (filter.startsWith("in.("))
        return filter.slice(4, -1).split(",").includes(row[k]);
      if (filter.startsWith("lte.")) return row[k] <= Number(filter.slice(4));
      return filter === `eq.${row[k]}`;
    }),
  );
  if (init.method === "PATCH") {
    if (
      body.provider &&
      rows.some((r) => !found.includes(r) && r.provider === body.provider)
    )
      return duplicate();
    for (const row of found) Object.assign(row, body);
    if (!url.searchParams.has("select"))
      return new Response(null, { status: 204 });
  }
  const sort = url.searchParams.get("order")?.split(".")[0];
  if (sort) found.sort((a, b) => b[sort] - a[sort]);
  const select = url.searchParams.get("select");
  if (select && select !== "*")
    found = found.map((r) =>
      Object.fromEntries(select.split(",").map((k) => [k, r[k]])),
    );
  const single = new Headers(init.headers)
    .get("accept")
    ?.includes("vnd.pgrst.object");
  return Response.json(single ? found[0] : found);
});
const m = await import("../lib/billing.ts");
const now = Date.parse("2026-12-23T00:00:00+03:00"),
  end = Date.parse("2027-01-07T00:00:00+03:00");
assert(!(await m.catalog("", now - 1)).offer);
assert((await m.catalog("", now)).offer);
assert(!(await m.catalog("", end)).offer);
const pro = { plan: "Pro", term: "monthly", currency: "USD", amount: 1330 };
const start = (owner, item = pro, t = now) =>
  m.startCheckout(owner, "member@example.org", item, t);
assert(!m.paymentReady("USD"));
await assert.rejects(start("a"), /not connected/);
const receiptInput = { ...pro, transactionId: "receipt-1234" };
const manual = await m.submitManualPayment("manual", receiptInput, now);
assert.equal(manual.dashboard.orders[0].amount, 1330);
assert.equal(manual.dashboard.orders[0].status, "Review");
assert.equal(manual.dashboard.account.plan, "Free");
await assert.rejects(
  m.submitManualPayment("other", receiptInput, now),
  /already submitted/,
);
await assert.rejects(
  m.submitManualPayment("other", { ...receiptInput, amount: 0 }, now),
  /price has changed/,
);
unavailable = true;
const offline = await m.dashboard("a", now);
assert.equal(offline.catalog.connected, false);
assert.equal(offline.accountUnavailable, true);
await assert.rejects(
  m.submitManualPayment("other", receiptInput, now),
  /unavailable/,
);
unavailable = false;
Object.assign(process.env, {
  CHAPA_SECRET_KEY: "CHASECK-isolated-fixture",
  CHAPA_WEBHOOK_SECRET: "isolated",
  CHAPA_CURRENCIES: "ETB,USD",
  PRYSM_ORIGIN: "https://example.org",
});
const signed = createHmac("sha256", "isolated").update("body").digest("hex");
assert(m.signedEvent("body", signed));
assert(!m.signedEvent("other", signed));
assert(!m.signedEvent("body", ""));
await assert.rejects(start("a", { ...pro, amount: 1 }), /price has changed/);
await assert.rejects(start("a", pro, end), /price has changed/);
function init() {
  provider
    .intercept({ path: "/v1/transaction/initialize", method: "POST" })
    .reply(200, {
      status: "success",
      data: { checkout_url: "https://checkout.chapa.co/pay/example" },
    });
}
function check(ref, owner, patch = {}, t = now) {
  provider
    .intercept({ path: "/v1/transaction/verify/" + ref, method: "GET" })
    .reply(200, {
      status: "success",
      data: {
        tx_ref: ref,
        reference: "charge-" + ref,
        currency: "USD",
        amount: "13.30",
        mode: "live",
        status: "success",
        method: "visa",
        ...patch,
      },
    });
  return m.verifyPayment(ref, owner, t);
}
init();
const { ref } = await start("a");
assert.equal(
  (await m.resume("a", ref, now)).url,
  "https://checkout.chapa.co/pay/example",
);
await assert.rejects(m.resume("b", ref, now), /not found/);
await assert.rejects(m.resume("a", ref, now + 3600000), /no longer/);
await assert.rejects(start("a"), /open checkout/);
await assert.rejects(m.verifyPayment(ref, "b", now), /not found/);
for (const patch of [
  { mode: "test" },
  { amount: 13.29 },
  { tx_ref: "wrong" },
  { currency: "ETB" },
]) {
  await assert.rejects(check(ref, "a", patch), /did not match/);
}
assert.equal(await check(ref, "a", { status: "pending" }), "Pending");
assert.equal((await m.access("a", now)).plan, "Free");
assert.equal(await check(ref, undefined), "Verified");
const paid = await m.access("a", now);
assert.equal(paid.method, "Visa");
assert.equal(paid.limits.messages, 150);
assert.equal(await check(ref, "a"), "Verified");
assert.deepEqual(changes, [{ owner: "a", action: "plan_change" }]);
assert.deepEqual(await m.access("a", now), paid);
assert.equal((await m.access("a", paid.until)).plan, "Free");
assert.equal((await m.dashboard("b", now)).orders.length, 0);
init();
const other = await start("b");
await assert.rejects(
  check(other.ref, "b", { reference: "charge-" + ref }),
  /already been used/,
);
assert.equal((await m.access("b", now)).plan, "Free");
for (const n of [2, 1]) {
  const t = (await m.access("a", now)).until - 1000;
  assert.equal(
    (await m.catalog("a", t)).products.find(
      (p) => p.plan === "Pro" && p.term === "monthly" && p.currency === "USD",
    ).cycles,
    n,
  );
  init();
  const order = await start("a", pro, t);
  assert.equal(await check(order.ref, "a", {}, t), "Verified");
}
assert(
  (
    await m.catalog("a", (await m.access("a", now)).until - 1000)
  ).products.every((p) => !p.discount),
);
for (const [method, name] of [
  ["cbe", "CBE"],
  ["telebirr", "Telebirr"],
  ["mastercard", "Mastercard"],
  ["awash", "Awash Bank"],
]) {
  const currency = method === "mastercard" ? "USD" : "ETB";
  const amount = currency === "USD" ? 32900 : 3290000;
  init();
  const o = await start(method, {
    currency,
    amount,
    plan: "Elite",
    term: "yearly",
  });
  const body = { currency, amount: amount / 100, method };
  assert.equal(await check(o.ref, method, body), "Verified");
  const sub = await m.access(method, now);
  assert.equal(sub.plan, "Elite");
  assert.equal(sub.method, name);
  assert.equal(sub.limits.images, 60);
  assert.equal(sub.until, Date.parse("2027-12-23T00:00:00+03:00"));
  assert.equal(
    await check(o.ref, method, { ...body, status: "refunded" }),
    "Reversed",
  );
  assert.equal(await check(o.ref, method, body), "Reversed");
  assert.equal((await m.access(method, now)).plan, "Free");
}
init();
const cancelled = await start("ended");
assert.equal(
  await check(cancelled.ref, "ended", { status: "cancelled" }),
  "Cancelled",
);
assert.equal((await m.access("ended", now)).plan, "Free");
init();
const failed = await start("ended");
assert.equal(await check(failed.ref, "ended", { status: "failed" }), "Failed");
assert.equal((await m.access("ended", now)).plan, "Free");
init();
const renewal = await start("late");
await check(renewal.ref, "late");
const expiration = (await m.access("late", now)).until;
init();
const renewOrder = await start("late", pro, expiration - 1000);
assert.equal(
  await check(renewOrder.ref, "late", {}, expiration + 1000),
  "Verified",
);
assert.equal((await m.access("late", expiration + 1000)).plan, "Pro");
init();
const device = "passkey:verified-device";
const receipt = "reader@example.org";
const order = await m.startCheckout(device, receipt, pro, now);
await assert.rejects(m.verifyPayment(order.ref, receipt, now), /not found/);
assert.equal(await check(order.ref, device), "Verified");
assert.equal((await m.access(device, now)).plan, "Pro");
assert.equal((await m.access(receipt, now)).plan, "Free");
agent.assertNoPendingInterceptors();
await agent.close();
console.log(
  "Offline payment, access, offer, renewal and reversal checks passed",
);
