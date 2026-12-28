import { randomBytes, createHash } from "node:crypto";
import { createRemoteJWKSet, customFetch, jwtVerify } from "jose";
import { EnvHttpProxyAgent, fetch as request } from "undici";
import { sbOpt, supabase } from "./db";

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
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const nowSec = () => Math.floor(Date.now() / 1000);

export async function validateFirebaseToken(token: string) {
  const config = firebaseConfig();
  if (!config) return null;
  try {
    const { payload } = await jwtVerify(token, keys, {
      algorithms: ["RS256"],
      issuer: ["https://securetoken.google.com/" + config.projectId],
      audience: config.projectId,
    });
    return {
      id: payload.sub,
      email: payload.email as string,
      displayName: payload.name as string || "",
      expires: (payload.exp as number) * 1000,
    };
  } catch {
    return null;
  }
}

export function startFirebaseSession(
  identity: NonNullable<Awaited<ReturnType<typeof validateFirebaseToken>>>,
) {
  const value = randomBytes(32).toString("base64url");
  void supabase.from("firebase_sessions_v1").upsert({
    digest: digest(value),
    project: identityProject()!,
    owner: identity.id,
    email: identity.email,
    display_name: identity.displayName,
    expires: identity.expires,
  }, { onConflict: "digest" });
  return value;
}

export async function firebaseMember(value?: string) {
  const project = identityProject();
  if (!project || !value || !/^[\w-]{43}$/.test(value)) return null;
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

export function revokeFirebaseSession(value?: string) {
  if (value)
    void supabase.from("firebase_sessions_v1").delete().eq("digest", digest(value));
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
    if (error) throw error;
    return { revision: 1 };
  }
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
  const secret = randomBytes(32).toString("base64url");
  const nonce = digest(secret);
  void supabase.from("google_nonces").upsert({
    digest: nonce,
    expires: nowSec() + 600,
  }, { onConflict: "digest" });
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
