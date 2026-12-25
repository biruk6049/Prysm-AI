// Isolated provider contract checks. Network connections and disk persistence disabled.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { MockAgent, setGlobalDispatcher } from "undici";
const agent = new MockAgent();
agent.disableNetConnect();
setGlobalDispatcher(agent);
const provider = agent.get("https://api.chapa.co");
process.env.PRYSM_DB = ":memory:";
delete process.env.CHAPA_SECRET_KEY;
const m = await import("../lib/billing.ts");
const now = Date.parse("2026-12-23T00:00:00+03:00"),
  end = Date.parse("2027-01-07T00:00:00+03:00");
assert(!m.catalog("", now - 1).offer);
assert(m.catalog("", now).offer);
assert(!m.catalog("", end).offer);
const pro = { plan: "Pro", term: "monthly", currency: "USD", amount: 1330 };
const start = (owner, item = pro, t = now) =>
  m.startCheckout(owner, "member@example.org", item, t);
assert(!m.paymentReady("USD"));
await assert.rejects(start("a"), /not connected/);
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
assert.equal(m.access("a", now).plan, "Free");
assert.equal(await check(ref, undefined), "Verified");
const paid = m.access("a", now);
assert.equal(paid.method, "Visa");
assert.equal(paid.limits.messages, 150);
assert.equal(await check(ref, "a"), "Verified");
assert.deepEqual(m.access("a", now), paid);
assert.equal(m.access("a", paid.until).plan, "Free");
assert.equal(m.dashboard("b", now).orders.length, 0);
init();
const other = await start("b");
await assert.rejects(
  check(other.ref, "b", { reference: "charge-" + ref }),
  /already been used/,
);
assert.equal(m.access("b", now).plan, "Free");
for (const n of [2, 1]) {
  const t = m.access("a", now).until - 1000;
  assert.equal(
    m
      .catalog("a", t)
      .products.find(
        (p) => p.plan === "Pro" && p.term === "monthly" && p.currency === "USD",
      ).cycles,
    n,
  );
  init();
  const order = await start("a", pro, t);
  assert.equal(await check(order.ref, "a", {}, t), "Verified");
}
assert(
  m
    .catalog("a", m.access("a", now).until - 1000)
    .products.every((p) => !p.discount),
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
  const sub = m.access(method, now);
  assert.equal(sub.plan, "Elite");
  assert.equal(sub.method, name);
  assert.equal(sub.limits.images, 60);
  assert.equal(sub.until, Date.parse("2027-12-23T00:00:00+03:00"));
  assert.equal(
    await check(o.ref, method, { ...body, status: "refunded" }),
    "Reversed",
  );
  assert.equal(await check(o.ref, method, body), "Reversed");
  assert.equal(m.access(method, now).plan, "Free");
}
init();
const cancelled = await start("ended");
assert.equal(
  await check(cancelled.ref, "ended", { status: "cancelled" }),
  "Cancelled",
);
assert.equal(m.access("ended", now).plan, "Free");
init();
const failed = await start("ended");
assert.equal(await check(failed.ref, "ended", { status: "failed" }), "Failed");
assert.equal(m.access("ended", now).plan, "Free");
init();
const renewal = await start("late");
await check(renewal.ref, "late");
const expiration = m.access("late", now).until;
init();
const renewOrder = await start("late", pro, expiration - 1000);
assert.equal(
  await check(renewOrder.ref, "late", {}, expiration + 1000),
  "Verified",
);
assert.equal(m.access("late", expiration + 1000).plan, "Pro");
init();
const device = "passkey:verified-device";
const receipt = "reader@example.org";
const order = await m.startCheckout(device, receipt, pro, now);
await assert.rejects(m.verifyPayment(order.ref, receipt, now), /not found/);
assert.equal(await check(order.ref, device), "Verified");
assert.equal(m.access(device, now).plan, "Pro");
assert.equal(m.access(receipt, now).plan, "Free");
agent.assertNoPendingInterceptors();
await agent.close();
console.log(
  "Offline payment, access, offer, renewal and reversal checks passed",
);
