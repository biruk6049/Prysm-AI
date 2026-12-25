import { DatabaseSync } from "node:sqlite";
import { randomBytes, createHash } from "node:crypto";
import { createRemoteJWKSet, customFetch, jwtVerify } from "jose";
import { EnvHttpProxyAgent, fetch as request } from "undici";

export const firebaseCookie = "prysm-firebase";
export function firebaseConfig() {
  const {
    FIREBASE_PROJECT_ID: projectId,
    FIREBASE_WEB_API_KEY: apiKey,
    FIREBASE_APP_ID: appId,
  } = process.env;
  if (
    !projectId ||
    !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId) ||
    !apiKey ||
    !/^AIza[\w-]{35}$/.test(apiKey) ||
    !appId ||
    !/^1:\d+:web:[0-9a-f]+$/i.test(appId)
  )
    return null;
  return {
    projectId,
    apiKey,
    appId,
    authDomain: projectId + ".firebaseapp.com",
  };
}
const dispatcher = new EnvHttpProxyAgent();
const keys = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
  ),
  {
    [customFetch]: async (url, options) =>
      (await request(url, {
        dispatcher,
        signal: options.signal,
        redirect: "error",
      })) as unknown as Response,
  },
);
export async function validateFirebaseToken(token: string) {
  const config = firebaseConfig();
  if (!config || typeof token !== "string" || token.length > 8192) return null;
  const { projectId, apiKey } = config;
  const { payload } = await jwtVerify(token, keys, {
    algorithms: ["RS256"],
    issuer: "https://securetoken.google.com/" + projectId,
    audience: projectId,
    requiredClaims: [
      "sub",
      "exp",
      "iat",
      "auth_time",
      "email",
      "email_verified",
      "firebase",
    ],
    maxTokenAge: "10m",
  });
  const { sub, email, exp, auth_time, iat } = payload;
  const claims = payload.firebase as {
    sign_in_provider?: string;
    tenant?: string;
  };
  const now = Math.floor(Date.now() / 1000);
  if (
    !sub ||
    sub.length > 128 ||
    !exp ||
    !iat ||
    typeof auth_time !== "number" ||
    auth_time > now ||
    auth_time > iat ||
    payload.aud !== projectId ||
    typeof email !== "string" ||
    !email ||
    payload.email_verified !== true ||
    claims?.tenant ||
    !["google.com", "password"].includes(claims?.sign_in_provider || "")
  )
    return null;
  // Confirm that the user is still verified and that Google hasn't revoked the session.
  const res = await request(
    "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + apiKey,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: token }),
      dispatcher,
      signal: AbortSignal.timeout(10000),
      redirect: "error",
    },
  );
  if (res.status >= 500 || res.status === 429)
    throw new Error("Firebase unavailable");
  if (!res.ok) return null;
  const { users } = (await res.json()) as {
    users?: {
      localId: string;
      disabled?: boolean;
      emailVerified?: boolean;
      email: string;
      validSince?: string;
      displayName?: string;
    }[];
  };
  const user = users?.[0];
  if (
    !user ||
    user.disabled ||
    user.emailVerified !== true ||
    user.email !== email ||
    user.localId !== sub ||
    Number(user.validSince || 0) > auth_time
  )
    return null;
  return {
    id: "firebase:" + projectId + ":" + sub,
    email,
    displayName: user.displayName?.trim().slice(0, 36) || "Member",
    expires: Math.min(exp, now + 3600),
  };
}
let connection: DatabaseSync | undefined;
function db() {
  if (!connection) {
    const d = new DatabaseSync(process.env.PRYSM_DB || "prysm.sqlite");
    d.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS firebase_sessions_v1(digest TEXT PRIMARY KEY,project TEXT NOT NULL,owner TEXT NOT NULL,email TEXT NOT NULL,display_name TEXT NOT NULL,expires INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS firebase_expiry ON firebase_sessions_v1(expires);
    CREATE TABLE IF NOT EXISTS firebase_workspaces_v1(owner TEXT PRIMARY KEY,revision INTEGER NOT NULL,state TEXT NOT NULL);`);
    connection = d;
  }
  return connection;
}
function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}
export function startFirebaseSession(
  identity: NonNullable<Awaited<ReturnType<typeof validateFirebaseToken>>>,
) {
  const value = randomBytes(32).toString("base64url");
  const d = db();
  d.prepare(
    "DELETE FROM firebase_sessions_v1 WHERE expires<=unixepoch()",
  ).run();
  d.prepare("INSERT INTO firebase_sessions_v1 VALUES(?,?,?,?,?,?)").run(
    digest(value),
    identityProject()!,
    identity.id,
    identity.email,
    identity.displayName,
    identity.expires,
  );
  return value;
}
export function firebaseMember(value?: string) {
  const project = identityProject();
  if (!project || !value || !/^[\w-]{43}$/.test(value)) return null;
  const row = db()
    .prepare(
      "SELECT owner,email,display_name FROM firebase_sessions_v1 WHERE digest=? AND project=? AND expires>unixepoch()",
    )
    .get(digest(value), project) as
    { owner: string; email: string; display_name: string } | undefined;
  return row
    ? {
        id: row.owner,
        email: row.email,
        user_metadata: { display_name: row.display_name },
      }
    : null;
}
export function revokeFirebaseSession(value?: string) {
  if (value)
    db()
      .prepare("DELETE FROM firebase_sessions_v1 WHERE digest=?")
      .run(digest(value));
}
export function readFirebaseWorkspace(id: string) {
  const row = db()
    .prepare("SELECT state,revision FROM firebase_workspaces_v1 WHERE owner=?")
    .get(id) as { state: string; revision: number } | undefined;
  return row
    ? { state: JSON.parse(row.state), revision: row.revision }
    : { revision: 0 };
}
export function saveFirebaseWorkspace(
  id: string,
  revision: number,
  state: unknown,
) {
  const content = JSON.stringify(state);
  if (Buffer.byteLength(content) > 1000000 || revision < 0) return null;
  const result = revision
    ? db()
        .prepare(
          "UPDATE firebase_workspaces_v1 SET revision=revision+1,state=? WHERE owner=? AND revision=?",
        )
        .run(content, id, revision)
    : db()
        .prepare(
          "INSERT INTO firebase_workspaces_v1 VALUES(?,1,?) ON CONFLICT(owner) DO NOTHING",
        )
        .run(id, content);
  return result.changes ? { revision: revision + 1 } : null;
}

// Google Identity Services can run independently of Firebase. Never join accounts by email.
export function googleWebClient() {
  const client = process.env.GOOGLE_CLIENT_ID?.trim();
  return client &&
    /^\d+-[\w-]+\.apps\.googleusercontent\.com$/.test(client) &&
    !firebaseConfig()
    ? client
    : null;
}
function identityProject() {
  const client = googleWebClient();
  return client ? "gis:" + client : firebaseConfig()?.projectId;
}
const googleKeys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
  {
    [customFetch]: async (url, options) =>
      (await request(url, {
        dispatcher,
        signal: options.signal,
        redirect: "error",
      })) as unknown as Response,
  },
);
export function newGoogleChallenge() {
  const d = db();
  d.exec(
    "CREATE TABLE IF NOT EXISTS google_nonces (digest TEXT PRIMARY KEY,expires INTEGER NOT NULL);DELETE FROM google_nonces WHERE expires<=unixepoch();",
  );
  const secret = randomBytes(32).toString("base64url");
  const nonce = digest(secret);
  d.prepare("INSERT INTO google_nonces VALUES(?,unixepoch()+600)").run(nonce);
  return { secret, nonce };
}
export async function googleIdentity(token: string, secret: string) {
  const client = googleWebClient();
  if (!client || !secret || !token || token.length > 10000) return null;
  const nonce = digest(secret);
  if (
    !db()
      .prepare(
        "DELETE FROM google_nonces WHERE digest=? AND expires>unixepoch()",
      )
      .run(nonce).changes
  )
    return null;
  const { payload: p } = await jwtVerify(token, googleKeys, {
    algorithms: ["RS256"],
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience: client,
    requiredClaims: ["iat", "exp", "sub", "email", "email_verified", "nonce"],
    maxTokenAge: "10m",
  });
  if (
    p.nonce !== nonce ||
    p.aud !== client ||
    (p.azp && p.azp !== client) ||
    p.email_verified !== true ||
    typeof p.email !== "string" ||
    !p.email ||
    !p.sub ||
    !p.exp
  )
    return null;
  return {
    id: "google:" + client + ":" + p.sub,
    email: p.email,
    displayName:
      typeof p.name === "string" && p.name.trim()
        ? p.name.trim().slice(0, 36)
        : "Member",
    expires: Math.min(p.exp, Math.floor(Date.now() / 1000) + 3600),
  };
}
