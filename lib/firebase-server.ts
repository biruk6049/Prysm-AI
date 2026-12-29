import { randomBytes, createHash } from "node:crypto";
import { createRemoteJWKSet, customFetch, jwtVerify } from "jose";
import { EnvHttpProxyAgent, fetch as request } from "undici";
import { hasAdminDb, sbOpt, supabase } from "./db";

export const firebaseCookie = "prysm-firebase";
export function firebaseConfig() {
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.firebase_project_id;
  const apiKey = process.env.FIREBASE_WEB_API_KEY || process.env.firebase_web_api_key;
  const appId = process.env.FIREBASE_APP_ID || process.env.firebase_app_id;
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
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"),
  {
    [customFetch]: async (url, options) =>
      (await request(url, {
        dispatcher,
        signal: options.signal,
        redirect: "error",
      })) as unknown as Response,
  },
);
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const nowSec = () => Math.floor(Date.now() / 1000);

export async function validateFirebaseToken(token: string) {
  const config = firebaseConfig();
  if (!config || !token || token.length > 3800) return null;
  const { payload } = await jwtVerify(token, keys, {
    algorithms: ["RS256"],
    issuer: "https://securetoken.google.com/" + config.projectId,
    audience: config.projectId,
    requiredClaims: ["sub", "email", "email_verified", "exp", "iat", "auth_time"],
    maxTokenAge: "1h",
  });
  const provider = payload.firebase as { sign_in_provider?: string; tenant?: string } | undefined;
  if (
    !payload.sub || !payload.exp || payload.email_verified !== true ||
    typeof payload.email !== "string" || !payload.email ||
    typeof payload.auth_time !== "number" || payload.auth_time > nowSec() + 30 ||
    provider?.tenant || !["google.com", "password"].includes(provider?.sign_in_provider || "")
  ) return null;

  // Check that the account is still enabled and the token has not been revoked.
  const lookup = await request(
    "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + config.apiKey,
    {
      dispatcher, method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: token }),
    },
  );
  if (!lookup.ok) return null;
  const result = await lookup.json() as { users?: Array<{
    localId: string; email: string; emailVerified: boolean; disabled?: boolean;
    validSince?: string; displayName?: string;
  }> };
  const user = result.users?.[0];
  if (!user || user.disabled || !user.emailVerified || user.localId !== payload.sub ||
      user.email !== payload.email || Number(user.validSince || 0) > payload.auth_time) return null;
  return {
    id: `firebase:${config.projectId}:${payload.sub}`,
    email: user.email,
    displayName: user.displayName || "",
    expires: Math.min(payload.exp, nowSec() + 3600),
  };
}

export async function startFirebaseSession(
  identity: NonNullable<Awaited<ReturnType<typeof validateFirebaseToken>>>,
  idToken?: string,
) {
  // Without an admin database, revalidate the short-lived Firebase token on
  // each request. Only the HTTP-only session cookie carries it.
  if (!hasAdminDb && idToken) return idToken;
  const value = randomBytes(32).toString("base64url");
  const { error } = await supabase.from("firebase_sessions_v1").insert({
    digest: digest(value),
    project: identityProject()!,
    owner: identity.id,
    email: identity.email,
    display_name: identity.displayName,
    expires: identity.expires,
  });
  if (error) throw error;
  return value;
}

export async function firebaseMember(value?: string) {
  const project = identityProject();
  // Existing short-lived Firebase cookies stay valid during the database cutover.
  if (value?.startsWith("eyJ") && value.includes(".")) {
    const identity = await validateFirebaseToken(value).catch(() => null);
    return identity && {
      id: identity.id,
      email: identity.email,
      user_metadata: { display_name: identity.displayName },
    };
  }
  if (!hasAdminDb || !project || !value || !/^[\w-]{43}$/.test(value)) return null;
  const row = await sbOpt<{
    owner: string;
    email: string;
    display_name: string;
  }>(
    supabase
      .from("firebase_sessions_v1")
      .select("owner, email, display_name")
      .eq("digest", digest(value))
      .eq("project", project)
      .gt("expires", nowSec())
      .maybeSingle(),
  );
  return row
    ? {
        id: row.owner,
        email: row.email,
        user_metadata: { display_name: row.display_name },
      }
    : null;
}

export async function revokeFirebaseSession(value?: string) {
  if (hasAdminDb && value && /^[\w-]{43}$/.test(value)) {
    const { error } = await supabase.from("firebase_sessions_v1").delete().eq("digest", digest(value));
    if (error) throw error;
  }
}

export async function readFirebaseWorkspace(id: string) {
  const row = await sbOpt<{ state: string; revision: number }>(
    supabase
      .from("firebase_workspaces_v1")
      .select("state, revision")
      .eq("owner", id)
      .maybeSingle(),
  );
  return row
    ? { state: JSON.parse(row.state), revision: row.revision }
    : { revision: 0 };
}

export async function saveFirebaseWorkspace(
  id: string,
  revision: number,
  state: unknown,
) {
  const content = JSON.stringify(state);
  if (Buffer.byteLength(content) > 1000000 || revision < 0) return null;
  if (revision > 0) {
    const { data, error } = await supabase
      .from("firebase_workspaces_v1")
      .update({ revision: revision + 1, state: content })
      .eq("owner", id)
      .eq("revision", revision)
      .select()
      .maybeSingle();
    if (error) throw error;
    return data ? { revision: revision + 1 } : null;
  } else {
    const { error } = await supabase.from("firebase_workspaces_v1").insert({
      owner: id,
      revision: 1,
      state: content,
    });
    if (error?.code === "23505") return null;
    if (error) throw error;
    return { revision: 1 };
  }
}

// Google Identity Services can run independently of Firebase. Never join accounts by email.
export function googleWebClient() {
  const client = (process.env.GOOGLE_CLIENT_ID || process.env.google_client_id)?.trim();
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
export async function newGoogleChallenge() {
  const secret = randomBytes(32).toString("base64url");
  const nonce = digest(secret);
  const { error } = await supabase.from("google_nonces").upsert({
    digest: nonce,
    expires: nowSec() + 600,
  }, { onConflict: "digest" });
  if (error) throw error;
  return { secret, nonce };
}
export async function googleIdentity(token: string, secret: string) {
  const client = googleWebClient();
  if (!client || !secret || !token || token.length > 10000) return null;
  const nonce = digest(secret);
  const { data, error } = await supabase
    .from("google_nonces")
    .delete()
    .eq("digest", nonce)
    .gt("expires", nowSec())
    .select();
  if (error || !data?.length) return null;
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
