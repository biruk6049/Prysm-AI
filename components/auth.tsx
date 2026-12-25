"use client";
import { GoogleLogin } from "./google-login";
import { Passkey } from "./passkey";
import { useState, useEffect } from "react";
import { AuthScene } from "./window";
import { Brand, Theme } from "./theme";
import {
  ArrowRight,
  ArrowLeft,
  Eye,
  EyeOff,
  Mail,
  KeyRound,
  ShieldCheck,
} from "lucide-react";
import dynamic from "next/dynamic";
import type { Config } from "./firebase-panel";
import { GoogleMark } from "./google-mark";
const FirebasePanel = dynamic(() => import("./firebase-panel"), {
  ssr: false,
  loading: () => <p role="status">Loading secure sign-in…</p>,
});
import { safePath } from "../lib/paths";
const titles = {
  signup: "Create your account",
  login: "Welcome back",
  magic: "Welcome back",
  reset: "Choose a new password",
  forgot: "Reset your password",
  verify: "Check your inbox",
};
type Action = keyof typeof titles;
export function Auth({
  signup = false,
  firebase = null,
  legacy = false,
  showOriginal = true,
  googleClient = null,
  initial,
}: {
  signup?: boolean;
  firebase?: Config | null;
  legacy?: boolean;
  showOriginal?: boolean;
  googleClient?: string | null;
  initial?: Action;
}) {
  const [action, set] = useState<Action>(
      initial || (signup ? "signup" : "login"),
    ),
    [editEmail, edit] = useState(true),
    [next, to] = useState("/app"),
    [token, enterCode] = useState(""),
    [pending, needsVerification] = useState(false),
    [notice, say] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [visible, show] = useState(false),
    [google, enable] = useState<boolean | null>(null),
    [pass, password] = useState(""),
    [accepted, accept] = useState(false),
    [email, changeEmail] = useState(""),
    [mode, setMode] = useState("signup"),
    [seconds, tick] = useState(0);
  const signingIn = action === "magic" || action === "login";
  const invalid =
    email.length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const needsPass = ["login", "signup", "reset"].includes(action);
  const suffix =
    "?next=" + encodeURIComponent(next) + (legacy ? "&provider=supabase" : "");
  useEffect(() => {
    const params = new URLSearchParams(location.search),
      dest = safePath(params.get("next"));
    to(dest);
    const recovery = params.get("mode") === "forgot";
    if (params.has("expired"))
      fail(
        "This link expired or was opened in another browser. Request a fresh email and use the same browser.",
      );
    if (params.has("cancelled"))
      say("Google sign-in was cancelled. You can try again or use email.");
    if (initial === "verify") {
      setMode(
        recovery
          ? "forgot"
          : params.get("mode") === "magic"
            ? "magic"
            : "signup",
      );
      try {
        const saved = sessionStorage.getItem("pending-email") || "";
        changeEmail(saved);
        edit(!saved);
        tick(
          Math.max(
            0,
            Math.ceil(
              (Number(sessionStorage.getItem("resend-at")) - Date.now()) / 1000,
            ),
          ),
        );
      } catch {}
    }
    const controller = new AbortController();
    async function check(first = false) {
      try {
        const r = await fetch(
          first && !firebase ? "/api/account?methods" : "/api/account",
          {
            cache: "no-store",
            signal: controller.signal,
          },
        );
        if (!r.ok) throw Error();
        const v = await r.json();
        if (first) enable(!!v.google);
        if (v.user?.verified && initial !== "reset") {
          try {
            sessionStorage.removeItem("pending-email");
            sessionStorage.removeItem("resend-at");
          } catch {}
          location.replace(
            initial === "verify" && recovery
              ? "/reset-password?next=" + encodeURIComponent(dest)
              : dest,
          );
        } else if (!v.user && initial === "reset")
          location.replace(
            "/forgot-password?provider=supabase&next=" +
              encodeURIComponent(dest),
          );
      } catch {
        if (!controller.signal.aborted && first)
          fail("Couldn’t check your session. Reload to try again.");
      }
    }
    void check(true);
    function resume() {
      if (initial === "verify" && !document.hidden) void check();
    }
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      controller.abort();
      window.removeEventListener("focus", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [initial]);
  useEffect(() => {
    if (seconds > 0) {
      const id = setTimeout(() => tick(seconds - 1), 1000);
      return () => clearTimeout(id);
    }
  }, [seconds]);
  function choose(a: Action) {
    set(a);
    fail("");
    say("");
    needsVerification(false);
    password("");
    show(false);
  }
  async function submit(kind: string, extra: Record<string, unknown> = {}) {
    if (busy) return;
    wait(true);
    say("");
    fail("");
    needsVerification(false);
    try {
      const r = await fetch("/api/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: kind,
          next,
          ...(kind === "google" ? {} : { email: email.trim() }),
          ...(["signup", "login", "reset"].includes(kind)
            ? { password: pass }
            : {}),
          ...extra,
        }),
      });
      const v = await r.json();
      if (!r.ok || v.error) {
        fail(v.error || "Please try again.");
        needsVerification(!!v.unverified);
        if (v.limit === "email") {
          if (action === "magic") set("login");
          fail(v.error);
        } else if (r.status === 429) tick(60);
        return;
      }
      if (kind === "verify-code") {
        try {
          sessionStorage.removeItem("pending-email");
          sessionStorage.removeItem("resend-at");
        } catch {}
        location.replace(v.redirect);
        return;
      }
      if (v.redirect?.startsWith("/verify-email")) {
        try {
          sessionStorage.setItem("pending-email", email.trim());
          sessionStorage.setItem("resend-at", String(Date.now() + 60000));
        } catch {}
        if (action === "verify") {
          tick(60);
          enterCode("");
          say(
            "Email requested. Use the newest message and check your spam folder.",
          );
          return;
        }
      }
      if (v.redirect) location.assign(v.redirect);
      else
        fail("The service did not return a sign-in destination. Please retry.");
    } catch {
      fail("Connection interrupted. Check your network and try again.");
    } finally {
      wait(false);
    }
  }
  const emailField = (
    <label className="r3float">
      <input
        name="email"
        type="email"
        required
        autoComplete="email"
        placeholder=" "
        aria-label="Email address"
        aria-invalid={invalid}
        value={email}
        onChange={(e) => changeEmail(e.target.value)}
      />
      <span>Email address</span>
      {invalid && (
        <small className="down">Enter a complete email address.</small>
      )}
    </label>
  );
  const feedback = (
    <>
      {error && (
        <div className="authAlert" role="alert">
          {error}
        </div>
      )}
      {notice && <small role="status">{notice}</small>}
    </>
  );
  return (
    <div className="authscreen r3auth">
      <div className="row between authnav">
        <Brand />
        <div className="row">
          <a href="/" className="row">
            <ArrowLeft size={15} />
            Home
          </a>
          <Theme />
        </div>
      </div>
      <div className="authinner">
        <AuthScene />
        <div className="authbox updatedAuth">
          {!showOriginal && !firebase && !initial ? (
            <>
              <h1>{titles[action]}</h1>
              <p>
                {signup
                  ? "Create a private workspace with your device."
                  : "Use your saved Prysm passkey."}
              </p>
              <Passkey signup={signup} next={next} />
              {googleClient && (
                <GoogleLogin
                  signup={signup}
                  next={next}
                  clientId={googleClient}
                />
              )}
              {feedback}
              <p className="authBottom">
                <a href={(signup ? "/login" : "/signup") + suffix}>
                  {signup
                    ? "Already have a passkey? Sign in"
                    : "Create an account"}
                </a>
              </p>
            </>
          ) : firebase ? (
            <>
              <FirebasePanel
                config={firebase}
                showOriginal={showOriginal}
                signup={signup}
                forgot={initial === "forgot"}
                next={next}
              />
              {feedback}
            </>
          ) : (
            <>
              {legacy && (
                <small className="mEyebrow">ORIGINAL SUPABASE ACCOUNT</small>
              )}
              {action === "verify" && (
                <img
                  className="r3verify prysmMark"
                  src="/mark.svg"
                  width="46"
                  height="48"
                  alt=""
                />
              )}
              <h1>{titles[action]}</h1>
              {action === "verify" ? (
                <>
                  <p>
                    {!editEmail && email ? (
                      <>
                        <strong>{email}</strong>
                        <br />
                      </>
                    ) : null}
                    Open the newest link in this browser. If the email contains
                    a code, enter it below.
                  </p>
                  <form
                    className="otpPanel"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!invalid) void submit("verify-code", { mode, token });
                    }}
                  >
                    {editEmail ? (
                      <div className="otpEmail">{emailField}</div>
                    ) : null}
                    <label>
                      Code from your email
                      <input
                        required
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        pattern="[0-9]{6,10}"
                        maxLength={10}
                        className="otpDigits"
                        placeholder="••••••"
                        value={token}
                        onChange={(e) =>
                          enterCode(e.target.value.replace(/\D/g, ""))
                        }
                      />
                    </label>
                    <button
                      className="primary"
                      disabled={busy || token.length < 6 || invalid || !email}
                    >
                      Verify code
                      <ArrowRight size={17} />
                    </button>
                  </form>
                  {feedback}
                  <button
                    className="secondary"
                    disabled={busy || seconds > 0 || !email || invalid}
                    onClick={() =>
                      submit(mode === "forgot" ? "forgot" : "resend")
                    }
                  >
                    {seconds
                      ? "Resend in " + seconds + "s"
                      : busy
                        ? "Please wait…"
                        : "Resend email"}
                  </button>
                  <p className="mailHint">
                    No message? Check spam and verify the address. If you’ve
                    signed up before, use the sign-in page.
                  </p>
                  <div className="row between authBottom">
                    <a
                      href={
                        (mode === "forgot"
                          ? "/forgot-password"
                          : mode === "magic"
                            ? "/login"
                            : "/signup") + suffix
                      }
                    >
                      Change email
                    </a>
                    <a href={"/login" + suffix}>Back to sign in</a>
                  </div>
                </>
              ) : (
                <>
                  <p>
                    {signup
                      ? "Save a passkey or verify your email to get started."
                      : signingIn
                        ? "Sign in to your Prysm workspace."
                        : action === "reset"
                          ? "Choose a password you haven’t used elsewhere."
                          : "Request a reset email, then open it in this browser."}
                  </p>
                  {(signup || signingIn) && !legacy && (
                    <>
                      <Passkey signup={signup} next={next} />
                      {googleClient && (
                        <GoogleLogin
                          signup={signup}
                          next={next}
                          clientId={googleClient}
                        />
                      )}
                      {(!google || googleClient) && (
                        <small className="r3or">or use email</small>
                      )}
                    </>
                  )}
                  {(signup || signingIn) &&
                    !googleClient &&
                    google === true && (
                      <>
                        <button
                          type="button"
                          className="secondary googleAuth"
                          disabled={busy}
                          onClick={() => {
                            if (signup && !accepted) {
                              fail(
                                "Accept the terms below before continuing with Google.",
                              );
                              return;
                            }
                            void submit("google");
                          }}
                        >
                          <GoogleMark />
                          Continue with Google
                        </button>
                        <small className="r3or">or use email</small>
                      </>
                    )}
                  {signingIn && (
                    <div
                      className="authChoices"
                      role="group"
                      aria-label="Sign-in method"
                    >
                      <button
                        aria-pressed={action === "magic"}
                        disabled={busy}
                        onClick={() => choose("magic")}
                      >
                        <Mail size={16} />
                        Email link
                      </button>
                      <button
                        aria-pressed={action === "login"}
                        disabled={busy}
                        onClick={() => choose("login")}
                      >
                        <KeyRound size={16} />
                        Password
                      </button>
                    </div>
                  )}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!invalid)
                        void submit(
                          action,
                          signup
                            ? {
                                accepted,
                                name: new FormData(e.currentTarget).get("name"),
                              }
                            : {},
                        );
                    }}
                  >
                    {signup && (
                      <label className="r3float">
                        <input
                          name="name"
                          maxLength={36}
                          required
                          autoComplete="name"
                          placeholder=" "
                          aria-label="Full name"
                        />
                        <span>Full name</span>
                      </label>
                    )}
                    {action !== "reset" && emailField}
                    {needsPass && (
                      <label>
                        <span className="pass r3float">
                          <input
                            type={visible ? "text" : "password"}
                            required
                            autoComplete={
                              action === "login"
                                ? "current-password"
                                : "new-password"
                            }
                            minLength={action === "login" ? 1 : 10}
                            placeholder=" "
                            aria-label="Password"
                            value={pass}
                            onChange={(e) => password(e.target.value)}
                          />
                          <span>Password</span>
                          <button
                            type="button"
                            aria-label={
                              visible ? "Hide password" : "Show password"
                            }
                            className="icon"
                            onClick={() => show(!visible)}
                          >
                            {visible ? <EyeOff /> : <Eye />}
                          </button>
                        </span>
                        {action !== "login" && (
                          <small>
                            <i
                              className="r3meter"
                              style={{
                                width: Math.min(100, pass.length * 6.5) + "%",
                              }}
                            />
                            {pass.length < 10
                              ? "Use at least 10 characters."
                              : pass.length >= 15
                                ? "Good length. Use a unique password."
                                : "Add more words for a stronger password."}
                          </small>
                        )}
                      </label>
                    )}
                    {action === "login" && (
                      <a
                        className="quietlink"
                        href={"/forgot-password" + suffix}
                      >
                        Forgot password?
                      </a>
                    )}
                    {signup && (
                      <label className="consent">
                        <input
                          type="checkbox"
                          required
                          checked={accepted}
                          onChange={(e) => accept(e.target.checked)}
                        />
                        <span>
                          I accept the{" "}
                          <a target="_blank" href="/docs#terms">
                            terms
                          </a>{" "}
                          and understand that Prysm provides market information
                          for educational use.
                        </span>
                      </label>
                    )}
                    {feedback}
                    {pending && (
                      <button
                        className="secondary"
                        type="button"
                        disabled={busy}
                        onClick={() => submit("resend")}
                      >
                        Send verification email
                      </button>
                    )}
                    <button
                      className="primary"
                      disabled={busy || (seconds > 0 && action !== "login")}
                    >
                      {busy
                        ? "Please wait…"
                        : seconds && action !== "login"
                          ? "Retry in " + seconds + "s"
                          : action === "login"
                            ? "Sign in"
                            : signup
                              ? "Create account"
                              : action === "reset"
                                ? "Update password"
                                : action === "magic"
                                  ? "Send sign-in email"
                                  : "Send reset email"}
                      <ArrowRight size={17} />
                    </button>
                  </form>
                  {action === "magic" && (
                    <div className="authNote">
                      <ShieldCheck size={17} />
                      <span>
                        Use the link or code in your email. No password needed.
                      </span>
                    </div>
                  )}
                  <p className="authBottom">
                    {signingIn ? (
                      <>
                        New to Prysm?{" "}
                        <a href={"/signup" + suffix}>Create an account</a>
                      </>
                    ) : (
                      <>
                        {signup ? "Already have an account? " : ""}
                        <a href={"/login" + suffix}>Sign in</a>
                      </>
                    )}
                  </p>
                  {(signingIn || signup) && google === false && (
                    <small className="safeLine googleOff">
                      <ShieldCheck size={15} /> Your workspace is private
                    </small>
                  )}
                </>
              )}
              {legacy && (
                <a
                  className="authBottom"
                  href={"/login?next=" + encodeURIComponent(next)}
                >
                  Use Firebase sign-in
                </a>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
