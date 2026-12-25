import { passkeyMember, keyCookie } from "./passkeys";
import { createServerClient } from "@supabase/ssr";
import { firebaseMember, firebaseCookie } from "./firebase-server";
import { cookies } from "next/headers";
import { EnvHttpProxyAgent, fetch as request } from "undici";
const agent = new EnvHttpProxyAgent();
export const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
export const hasSupabase = !!(url && key);
export const origin = process.env.PRYSM_ORIGIN || "http://localhost:3000";
export { safePath } from "./paths";
export async function client(readOnly = false) {
  if (!hasSupabase) return null;
  const jar = await cookies();
  const transport: typeof fetch = async (u, opts) =>
    (await request(String(u), {
      ...(opts as any),
      dispatcher: agent,
      signal: AbortSignal.timeout(12000),
    })) as unknown as Response;
  return createServerClient(url, key, {
    global: { fetch: transport },
    cookies: {
      getAll: () => jar.getAll(),
      setAll(list) {
        if (readOnly) return;
        for (const { name, value, options } of list)
          jar.set(name, value, {
            ...options,
            path: "/",
            secure: origin.startsWith("https:"),
            sameSite: "lax",
            httpOnly: true,
          });
      },
    },
  });
}
export async function google() {
  if (!hasSupabase) return false;
  try {
    const res = await request(url + "/auth/v1/settings", {
      headers: { apikey: key },
      dispatcher: agent,
      signal: AbortSignal.timeout(5000),
    });
    return Boolean(((await res.json()) as any).external.google);
  } catch {
    return false;
  }
}
export const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export function validPost(r: Request) {
  if (
    r.headers.get("content-type")?.split(";")[0] !== "application/json" ||
    r.headers.get("sec-fetch-site") === "cross-site"
  )
    return false;
  const source = r.headers.get("origin");
  if (!source || source === origin) return true;
  try {
    const target = new URL(source);
    return (
      ["http:", "https:"].includes(target.protocol) &&
      target.host === r.headers.get("host")
    );
  } catch {
    return false;
  }
}
const attempts = new Map<string, number[]>();
export function limited(key: string, max = 10, span = 60000) {
  const now = Date.now(),
    times = (attempts.get(key) || []).filter((t) => now - t < span);
  if (times.length >= max) return true;
  if (attempts.size > 3000) attempts.delete(attempts.keys().next().value!);
  attempts.set(key, [...times, now]);
  return false;
}

// Providers have separate user ID namespaces. Never link solely by email.
export async function verifiedMember(db?: Awaited<ReturnType<typeof client>>) {
  const jar = await cookies();
  const pk = jar.get(keyCookie)?.value;
  if (pk) return passkeyMember(pk, origin);
  const value = jar.get(firebaseCookie)?.value;
  if (value) return firebaseMember(value);
  if (!hasSupabase) return null;
  const auth = db || (await client());
  if (!auth) return null;
  const {
    data: { user },
    error,
  } = await auth.auth.getUser();
  return !error && user?.email && user.email_confirmed_at && !user.is_anonymous
    ? user
    : null;
}
export function signInRequired() {
  return json({ error: "Sign in to your verified account to continue." }, 401);
}
