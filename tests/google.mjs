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
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://offline.invalid";
process.env.SUPABASE_SECRET_KEY = "fixture";
const rows = new Map();
mock.method(globalThis, "fetch", async (request, init) => {
  const url = new URL(request.url || request);
  assert.equal(url.origin, "https://offline.invalid");
  const table = url.pathname.split("/").at(-1);
  const field = table === "firebase_workspaces_v1" ? "owner" : "digest";
  const body = init.body && JSON.parse(init.body);
  const key = table + ":" + (body?.[field] || url.searchParams.get(field)?.slice(3));
  const row = rows.get(key);
  if (init.method === "POST") {
    rows.set(key, body);
    return new Response(null, {status: 201});
  }
  if (init.method === "DELETE") rows.delete(key);
  const project = url.searchParams.get("project");
  return Response.json(row && (!project || project === "eq." + row.project) ? [row] : []);
});
delete process.env.FIREBASE_PROJECT_ID;
delete process.env.GOOGLE_CLIENT_ID;
const f = await import("../lib/firebase-server.ts");
assert.equal(f.googleWebClient(), null);
const client = "123456-prysm.apps.googleusercontent.com";
process.env.GOOGLE_CLIENT_ID = client;
assert.equal(f.googleWebClient(), client);
agent
  .get("https://www.googleapis.com")
  .intercept({ path: "/oauth2/v3/certs" })
  .reply(200, { keys: [key] })
  .persist();
async function sign(nonce, claims = {}) {
  return new SignJWT({
    nonce,
    email: "reader@example.org",
    email_verified: true,
    sub: "12345",
    iss: "https://accounts.google.com",
    aud: client,
    ...claims,
  })
    .setIssuedAt()
    .setExpirationTime("1h")
    .setProtectedHeader({ alg: "RS256", kid: "test" })
    .sign(privateKey);
}
const { secret, nonce } = await f.newGoogleChallenge();
const token = await sign(nonce);
const user = await f.googleIdentity(token, secret);
assert.equal(user.id, "google:" + client + ":12345");
assert.equal(await f.googleIdentity(token, secret), null);
for (const claims of [
  { email_verified: false },
  { nonce: "other" },
  { azp: "other" },
]) {
  const c = await f.newGoogleChallenge();
  assert.equal(
    await f.googleIdentity(await sign(c.nonce, claims), c.secret),
    null,
  );
}
for (const claims of [{ aud: "other" }, { iss: "other" }]) {
  const c = await f.newGoogleChallenge();
  await assert.rejects(
    f.googleIdentity(await sign(c.nonce, claims), c.secret),
    { code: "ERR_JWT_CLAIM_VALIDATION_FAILED" },
  );
}
const cookie = await f.startFirebaseSession(user);
assert.equal((await f.firebaseMember(cookie)).id, user.id);
await f.saveFirebaseWorkspace(user.id, 0, { name: "Only Google" });
assert.equal((await f.readFirebaseWorkspace("passkey:12345")).state, undefined);
process.env.GOOGLE_CLIENT_ID = "123456-different.apps.googleusercontent.com";
assert.equal(await f.firebaseMember(cookie), null);
process.env.GOOGLE_CLIENT_ID = client;
await f.revokeFirebaseSession(cookie);
assert.equal(await f.firebaseMember(cookie), null);
mock.restoreAll();
await agent.close();
console.log(
  "Google identity, challenge, session isolation and sign-out checks passed offline",
);
