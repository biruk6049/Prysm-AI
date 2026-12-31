import { revokePasskey, keyCookie } from "../../../lib/passkeys";
import { cookies } from "next/headers";
import { recordEvent } from "../../../lib/settings/store";
import {
  firebaseCookie,
  googleWebClient,
  firebaseConfig,
  revokeFirebaseSession,
} from "../../../lib/firebase-server";
import {
  client,
  verifiedMember,
  json,
  google,
  origin,
  safePath,
  validPost,
  limited,
} from "../../../lib/account";

export async function GET(req: Request) {
  const db = await client();
  const user = await verifiedMember(db);
  const showGoogle = new URL(req.url).searchParams.has("methods");
  return json({
    user: user
      ? {
          id: user.id,
          verified: true,
          email: user.email,
          user_metadata: { display_name: user.user_metadata.display_name },
        }
      : null,
    google: showGoogle && (!!googleWebClient() || (await google())),
    firebase: showGoogle && !!firebaseConfig(),
    passkey: showGoogle,
  });
}

function authError(error: { code?: string; status?: number; message: string }) {
  const code = error.code;
  if (code === "email_not_confirmed")
    return json(
      {
        unverified: true,
        error:
          "Confirm your email before signing in. Request a fresh email below.",
      },
      400,
    );
  if (code === "invalid_credentials")
    return json(
      {
        error:
          "That email and password didn’t match. Use Email link to sign in without a password.",
      },
      400,
    );
  if (
    code === "email_address_not_authorized" ||
    /email address not authorized/i.test(error.message)
  )
    return json(
      {
        error:
          "The email service can’t deliver to this address yet. Contact the site owner to enable email delivery.",
      },
      403,
    );
  if (code === "over_email_send_rate_limit") {
    return json(
      {
        limit: "email",
        error:
          "The email provider has reached its sending limit. No new message was sent. Use your existing password or try email again later.",
      },
      429,
    );
  }
  if (error.status === 429)
    return json(
      {
        limit: "attempts",
        error: "Too many requests. Please wait before trying again.",
      },
      429,
    );
  if (
    code === "otp_disabled" ||
    code === "signup_disabled" ||
    code === "user_not_found"
  )
    return json(
      {
        error:
          "We couldn’t request a sign-in email. Check the address or create an account if you’re new.",
      },
      400,
    );
  if (code === "weak_password")
    return json({ error: "Choose a longer, unique password." }, 400);
  if (code === "same_password")
    return json({ error: "Choose a different password." }, 400);
  if (code === "email_address_invalid")
    return json({ error: "Check the spelling of your email address." }, 400);
  if (
    error.status === 0 ||
    (error.status || 0) >= 500 ||
    /sending.*email/i.test(error.message)
  )
    return json(
      {
        error:
          "The authentication service couldn’t complete the request. Please try again later.",
      },
      503,
    );
  return json(
    {
      error:
        "We couldn’t complete this request. Check your details and try again.",
    },
    400,
  );
}
export async function POST(req: Request) {
  if (!validPost(req) || Number(req.headers.get("content-length")) > 5000)
    return json({ error: "Invalid request." }, 400);
  try {
    return await handle(req);
  } catch {
    return json(
      { error: "Sign-in is temporarily unavailable. Try again in a moment." },
      503,
    );
  }
}
async function handle(req: Request) {
  const {
    action,
    email: raw,
    password,
    name,
    next,
    accepted,
    token,
    mode,
  } = (await req.json().catch(() => null)) || {};
  const target = safePath(next),
    db = await client();
  const callback = origin + "/auth/callback?next=" + encodeURIComponent(target);
  if (action === "out") {
    const jar = await cookies();
    if (jar.has(keyCookie)) {
      await revokePasskey(jar.get(keyCookie)?.value);
      jar.delete(keyCookie);
    }
    if (jar.has(firebaseCookie)) {
      await revokeFirebaseSession(jar.get(firebaseCookie)?.value);
      jar.delete(firebaseCookie);
    }
    if (
      !db ||
      !jar.getAll().some((c) => /^sb-.*-auth-token(\.\d+)?$/.test(c.name))
    )
      return json({});
    const { error } = await db.auth.signOut({ scope: "local" });
    return error ? authError(error) : json({});
  }
  if (!db) return json({ error: "Use the primary sign-in page." }, 503);
  if (
    limited(
      "auth:" +
        String(req.headers.get("x-forwarded-for")?.split(",")[0] || "local"),
      15,
    )
  )
    return json({ error: "Please wait one minute before trying again." }, 429);
  if (action === "google") {
    if (!(await google()))
      return json(
        {
          error: "Google sign-in is not connected. Use your email or password.",
        },
        503,
      );
    const { data, error } = await db.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: callback,
        skipBrowserRedirect: true,
        queryParams: { prompt: "select_account" },
      },
    });
    if (error) return authError(error);
    return json({ redirect: data.url });
  }
  if (
    ["signup", "reset"].includes(action) &&
    (typeof password !== "string" || password.length < 10)
  )
    return json({ error: "Use at least 10 characters." }, 400);
  if (action === "reset") {
    if ((await cookies()).has(firebaseCookie))
      return json({ error: "Use the reset link sent by Firebase." }, 400);
    if (!(await verifiedMember(db)))
      return json(
        { error: "Your session expired. Request a new reset email." },
        401,
      );
    const { data, error } = await db.auth.updateUser({ password });
    if (!error && data.user) await recordEvent(data.user.id, "password_change");
    return error ? authError(error) : json({ redirect: target });
  }
  const email = typeof raw === "string" ? raw.trim() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
    return json({ error: "Enter a valid email address." }, 400);
  if (action === "verify-code") {
    if (
      typeof token !== "string" ||
      !/^\d{6,10}$/.test(token) ||
      !["signup", "magic", "forgot"].includes(mode)
    )
      return json({ error: "Enter the code from your latest email." }, 400);
    const result = await db.auth.verifyOtp({
      email,
      token,
      type: mode === "forgot" ? "recovery" : "email",
    });
    if (result.error?.status === 429) return authError(result.error);
    if (
      result.error ||
      !result.data.session ||
      !result.data.user?.email_confirmed_at ||
      result.data.user.is_anonymous
    )
      return json(
        {
          error:
            "This code is invalid or expired. Check the latest email or request a new one.",
        },
        400,
      );
    await recordEvent(result.data.user.id, "login");
    return json({
      redirect:
        mode === "forgot"
          ? "/reset-password?next=" + encodeURIComponent(target)
          : target,
    });
  }
  if (action === "login" && (typeof password !== "string" || !password))
    return json({ error: "Enter your password." }, 400);
  if (
    action === "signup" &&
    (accepted !== true || typeof name !== "string" || !name.trim())
  )
    return json({ error: "Enter your name and accept the terms." }, 400);
  const requestLink = () =>
    db.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: callback, shouldCreateUser: false },
    });
  const pending = (kind: string) =>
    json({
      redirect:
        "/verify-email?mode=" + kind + "&next=" + encodeURIComponent(target),
    });
  if (action === "magic" || action === "resend") {
    // A new request generates a fresh PKCE verifier even on another device.
    const { error } = await requestLink();
    return error ? authError(error) : pending("magic");
  }
  if (action === "forgot") {
    const { error } = await db.auth.resetPasswordForEmail(email, {
      redirectTo: callback + "&reset=1",
    });
    return error ? authError(error) : pending("forgot");
  }
  if (action !== "signup" && action !== "login")
    return json({ error: "Unknown request." }, 400);
  const { data, error } =
    action === "signup"
      ? await db.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: name.trim().slice(0, 36) },
            emailRedirectTo: callback,
          },
        })
      : await db.auth.signInWithPassword({ email, password });
  // Supabase can mask repeated registration as a success with empty identities.
  // Request real passwordless authentication without changing the existing password.
  if (
    action === "signup" &&
    (error?.code === "user_already_exists" ||
      error?.code === "email_exists" ||
      (!error && !data.session && data.user?.identities?.length === 0))
  ) {
    const retry = await requestLink();
    if (retry.error) return authError(retry.error);
    return pending("signup");
  }
  if (error) return authError(error);
  if (!data.session) return pending("signup");
  const jar = await cookies();
  if (jar.has(keyCookie)) {
    await revokePasskey(jar.get(keyCookie)?.value);
    jar.delete(keyCookie);
  }
  if (jar.has(firebaseCookie)) {
    await revokeFirebaseSession(jar.get(firebaseCookie)?.value);
    jar.delete(firebaseCookie);
  }
  if (!data.user?.email_confirmed_at || data.user.is_anonymous)
    return json(
      { unverified: true, error: "Verify your email before continuing." },
      403,
    );
  await recordEvent(data.user.id, "login");
  return json({
    redirect:
      action === "signup"
        ? "/onboarding?next=" + encodeURIComponent(target)
        : target,
  });
}
