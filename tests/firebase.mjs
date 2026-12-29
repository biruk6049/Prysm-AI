// Offline test only. Fresh, isolated signing keys and a mock of Google's public APIs.
import assert from "node:assert/strict";
import { mock } from "node:test";
import { EnvHttpProxyAgent, MockAgent } from "undici";
import { generateKeyPair, SignJWT, exportJWK } from "jose";
const agent = new MockAgent();
agent.disableNetConnect();
mock.method(
  EnvHttpProxyAgent.prototype,
  "dispatch",
  agent.dispatch.bind(agent),
);
const { publicKey, privateKey } = await generateKeyPair("RS256");
const key = {
  ...(await exportJWK(publicKey)),
  kid: "test",
  alg: "RS256",
  use: "sig",
};
const project = "offline-prysm";
const apiKey = "AIza" + "x".repeat(35);
const seconds = Math.floor(Date.now() / 1000);
const user = {
  localId: "user1",
  email: "reader@example.org",
  emailVerified: true,
};
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://offline.invalid";
const tokenOnly = process.argv.includes("--token-only");
delete process.env.SUPABASE_SERVICE_ROLE_KEY;
if (tokenOnly) delete process.env.SUPABASE_SECRET_KEY;
else process.env.SUPABASE_SECRET_KEY = "offline-test-only";
const tables = new Map();
mock.method(globalThis, "fetch", async (request, init) => {
  const url = new URL(request.url || request);
  assert.equal(url.origin, "https://offline.invalid");
  const table = url.pathname.split("/").at(-1);
  const field = table === "firebase_sessions_v1" ? "digest" : "owner";
  const body = init.body && JSON.parse(init.body);
  const id = table + ":" + (body?.[field] || url.searchParams.get(field)?.slice(3));
  const row = tables.get(id);
  if (init.method === "POST") {
    if (row) return Response.json({ code: "23505" }, { status: 409 });
    tables.set(id, body);
    return new Response(null, { status: 201 });
  }
  if (init.method === "DELETE") {
    tables.delete(id);
    return new Response(null, { status: 204 });
  }
  if (init.method === "PATCH") {
    if (url.searchParams.get("revision") !== `eq.${row?.revision}`)
      return Response.json([]);
    Object.assign(row, body);
    return Response.json(row);
  }
  if (row?.expires) {
    assert.equal(url.searchParams.get("project"), "eq." + project);
    assert.match(url.searchParams.get("expires"), /^gt\.\d+$/);
    if (row.expires <= seconds) return Response.json([]);
  }
  return Response.json(row ? [row] : []);
});
delete process.env.FIREBASE_PROJECT_ID;
const f = await import("../lib/firebase-server.ts");
assert.equal(f.firebaseConfig(), null);
assert.equal(await f.validateFirebaseToken("missing"), null);
Object.assign(process.env, {
  FIREBASE_PROJECT_ID: project,
  FIREBASE_WEB_API_KEY: apiKey,
  FIREBASE_APP_ID: "1:123:web:abc",
});
agent
  .get("https://www.googleapis.com")
  .intercept({
    path: "/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
  })
  .reply(200, { keys: [key] });
function lookup(extra = {}) {
  agent
    .get("https://identitytoolkit.googleapis.com")
    .intercept({ method: "POST", path: "/v1/accounts:lookup?key=" + apiKey })
    .reply(200, { users: [{ ...user, ...extra }] });
}
const sign = (claims = {}) =>
  new SignJWT({
    email_verified: true,
    email: user.email,
    auth_time: seconds,
    sub: user.localId,
    iat: seconds,
    exp: seconds + 3500,
    iss: "https://securetoken.google.com/" + project,
    aud: project,
    firebase: { sign_in_provider: "google.com" },
    ...claims,
  })
    .setProtectedHeader({ alg: "RS256", kid: "test" })
    .sign(privateKey);
for (const claims of [
  { aud: "unrelated" },
  { exp: seconds - 20 },
  { iss: "https://example.org" },
]) {
  await assert.rejects(f.validateFirebaseToken(await sign(claims)));
}
for (const claims of [
  { email_verified: false },
  { firebase: { sign_in_provider: "anonymous" } },
  { firebase: { sign_in_provider: "password", tenant: "other" } },
]) {
  assert.equal(await f.validateFirebaseToken(await sign(claims)), null);
}
for (const updated of [
  { emailVerified: false },
  { disabled: true },
  { localId: "another" },
  { validSince: String(seconds + 99) },
]) {
  lookup(updated);
  assert.equal(await f.validateFirebaseToken(await sign()), null);
}
for (const provider of ["password", "google.com"]) {
  lookup();
  const token = await sign({ firebase: { sign_in_provider: provider } });
  const member = await f.validateFirebaseToken(token);
  assert.equal(member.id, "firebase:" + project + ":user1");
  const cookie = await f.startFirebaseSession(member, token);
  if (tokenOnly) {
    lookup();
    assert.equal((await f.firebaseMember(cookie)).id, member.id);
    lookup({ disabled: true });
    assert.equal(await f.firebaseMember(cookie), null);
    assert.equal(await f.firebaseMember("invalid"), null);
    continue;
  }
  assert.notEqual(cookie, token);
  assert.equal((await f.firebaseMember(cookie)).id, member.id);
  await f.revokeFirebaseSession(cookie);
  assert.equal(await f.firebaseMember(cookie), null);
  const expired = await f.startFirebaseSession({ ...member, expires: seconds - 1 });
  assert.equal(await f.firebaseMember(expired), null);
}
const owner = "firebase:" + project + ":user1";
assert.deepEqual(await f.saveFirebaseWorkspace(owner, 0, { name: "Reader" }), {
  revision: 1,
});
assert.equal(await f.saveFirebaseWorkspace(owner, 0, {}), null);
assert.equal(await f.saveFirebaseWorkspace(owner, 2, {}), null);
assert.equal((await f.readFirebaseWorkspace(owner)).state.name, "Reader");
assert.equal((await f.readFirebaseWorkspace(owner + "2")).revision, 0);
agent.assertNoPendingInterceptors();
mock.restoreAll();
await agent.close();
console.log(
  "Passed offline Firebase identity, verified access, session, and workspace isolation tests",
);
