import { DatabaseSync } from "node:sqlite";
import { randomBytes, createHash } from "node:crypto";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type RegistrationResponseJSON,
  type AuthenticationResponseJSON,
} from "@simplewebauthn/server";

export const keyCookie = "prysm-passkey";
export const ceremonyCookie = "prysm-ceremony";
export const sessionSeconds = 86400;
const token = () => randomBytes(32).toString("base64url");
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
let connection: DatabaseSync | undefined;
function db() {
  if (!connection) {
    const d = new DatabaseSync(process.env.PRYSM_DB || "prysm.sqlite");
    d.exec(`PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS pk_credentials (credential_id TEXT PRIMARY KEY, rp TEXT NOT NULL, owner TEXT UNIQUE NOT NULL, name TEXT NOT NULL, public_key BLOB NOT NULL, counter INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS pk_challenges (digest TEXT PRIMARY KEY, origin TEXT NOT NULL, challenge TEXT NOT NULL, owner TEXT NOT NULL, name TEXT NOT NULL, expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS pk_sessions (digest TEXT PRIMARY KEY, owner TEXT NOT NULL, expires INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS pk_expiring ON pk_sessions(expires);
 CREATE INDEX IF NOT EXISTS pk_pending ON pk_challenges(expires);`);
    connection = d;
  }
  return connection;
}

export async function beginPasskey(origin: string, name: string | null) {
  const rpID = new URL(origin).hostname;
  const registering = name !== null;
  const owner = registering ? token() : "";
  const options = registering
    ? await generateRegistrationOptions({
        rpID,
        rpName: "Prysm",
        userName: name + " · " + owner.slice(0, 6),
        userDisplayName: name,
        userID: new Uint8Array(Buffer.from(owner, "base64url")),
        timeout: 90000,
        attestationType: "none",
        authenticatorSelection: {
          residentKey: "required",
          userVerification: "required",
        },
      })
    : await generateAuthenticationOptions({
        rpID,
        timeout: 90000,
        userVerification: "required",
      });
  const id = token();
  const d = db();
  d.exec(
    "DELETE FROM pk_challenges WHERE expires<=unixepoch(); DELETE FROM pk_sessions WHERE expires<=unixepoch();",
  );
  d.prepare("INSERT INTO pk_challenges VALUES(?,?,?,?,?,unixepoch()+180)").run(
    digest(id),
    origin,
    options.challenge,
    owner,
    name || "",
  );
  return { options, id };
}
export async function finishPasskey(
  origin: string,
  id: string,
  response: RegistrationResponseJSON | AuthenticationResponseJSON,
) {
  const d = db();
  const row = d
    .prepare(
      "DELETE FROM pk_challenges WHERE digest=? AND origin=? AND expires>unixepoch() RETURNING challenge,owner,name",
    )
    .get(digest(id), origin) as
    { challenge: string; owner: string; name: string } | undefined;
  if (!row || !response?.id || typeof response.id !== "string") return null;
  const rp = new URL(origin).hostname;
  const expected = {
    expectedChallenge: row.challenge,
    expectedOrigin: origin,
    expectedRPID: rp,
    requireUserVerification: true,
  };
  let owner = row.owner;
  if (owner) {
    const registration = await verifyRegistrationResponse({
      ...expected,
      response: response as RegistrationResponseJSON,
    });
    if (!registration.verified || !registration.registrationInfo) return null;
    const c = registration.registrationInfo.credential;
    if (c.id !== response.id) return null;
    const saved = d
      .prepare(
        "INSERT INTO pk_credentials VALUES(?,?,?,?,?,?) ON CONFLICT DO NOTHING",
      )
      .run(c.id, rp, owner, row.name, c.publicKey, c.counter);
    if (!saved.changes) return null;
  } else {
    const stored = d
      .prepare(
        "SELECT owner,public_key,counter FROM pk_credentials WHERE credential_id=? AND rp=?",
      )
      .get(response.id, rp) as
      { owner: string; public_key: Uint8Array; counter: number } | undefined;
    const assertion = response as AuthenticationResponseJSON;
    if (!stored || assertion.response.userHandle !== stored.owner) return null;
    const auth = await verifyAuthenticationResponse({
      ...expected,
      response: assertion,
      credential: {
        id: response.id,
        publicKey: new Uint8Array(stored.public_key),
        counter: stored.counter,
      },
    });
    if (!auth.verified) return null;
    const changed = d
      .prepare(
        "UPDATE pk_credentials SET counter=? WHERE credential_id=? AND counter=?",
      )
      .run(auth.authenticationInfo.newCounter, response.id, stored.counter);
    if (!changed.changes) return null;
    owner = stored.owner;
  }
  const session = token();
  d.prepare("INSERT INTO pk_sessions VALUES(?,?,unixepoch()+?)").run(
    digest(session),
    owner,
    sessionSeconds,
  );
  return { session, registered: !!row.owner };
}
export function passkeyMember(value: string, origin: string) {
  if (!/^[\w-]{43}$/.test(value)) return null;
  const user = db()
    .prepare(
      "SELECT owner,name FROM pk_sessions JOIN pk_credentials USING(owner) WHERE digest=? AND rp=? AND expires>unixepoch()",
    )
    .get(digest(value), new URL(origin).hostname) as
    { owner: string; name: string } | undefined;
  return user
    ? {
        id: "passkey:" + user.owner,
        email: "",
        user_metadata: { display_name: user.name },
      }
    : null;
}
export function revokePasskey(value?: string) {
  if (value)
    db().prepare("DELETE FROM pk_sessions WHERE digest=?").run(digest(value));
}
