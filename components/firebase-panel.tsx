"use client";
import { Passkey } from "./passkey";
import { useState, useEffect } from "react";
import { initializeApp, getApps } from "firebase/app";
import {
  initializeAuth,
  getAuth,
  inMemoryPersistence,
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
  reload,
  type User,
} from "firebase/auth";
import { ArrowRight, CheckCircle, Eye, EyeOff, RefreshCw } from "lucide-react";
import { GoogleMark } from "./google-mark";
export type Config = {
  projectId: string;
  appId: string;
  authDomain: string;
  apiKey: string;
};
function authFor(config: Config) {
  const name = "prysm-" + config.projectId;
  const existing = getApps().find((app) => app.name === name);
  if (existing) return getAuth(existing);
  return initializeAuth(initializeApp(config, name), {
    persistence: inMemoryPersistence,
    popupRedirectResolver: browserPopupRedirectResolver,
  });
}
function message(code: string) {
  const messages: Record<string, string> = {
    "auth/invalid-credential":
      "Check your email and password. For an original Prysm account, use the existing account link below.",
    "auth/user-not-found":
      "Check your email and password or create an account.",
    "auth/wrong-password":
      "Check your email and password, or request a password reset.",
    "auth/invalid-email": "Check your email address.",
    "auth/email-already-in-use": "Try signing in or request a password reset.",
    "auth/weak-password": "Choose a longer, unique password.",
    "auth/operation-not-allowed":
      "This method hasn’t been enabled in Firebase yet. Try another sign-in method.",
    "auth/unauthorized-domain":
      `Google sign-in is unavailable on ${window.location.hostname}. The site owner needs to authorize this domain in Firebase. You can use email and password instead.`,
    "auth/unauthorized-continue-uri":
      "Firebase needs to authorize this website before it can send a return link.",
    "auth/popup-blocked":
      "Open Prysm in a new tab, allow pop-ups and try Google again.",
    "auth/popup-closed-by-user":
      "Google sign-in was closed. Try again when you’re ready.",
    "auth/cancelled-popup-request": "Google sign-in was cancelled.",
    "auth/too-many-requests":
      "Firebase temporarily limited requests. Please wait before trying again.",
    "auth/network-request-failed": "Check your connection and try again.",
    "auth/user-disabled": "Sign-in has been disabled for this account.",
    "auth/account-exists-with-different-credential":
      "Sign in with the method you used when you registered.",
    "auth/invalid-api-key":
      "The Firebase web configuration needs to be checked.",
  };
  return (
    messages[code] ||
    "Couldn’t complete sign-in. Try again or use another method."
  );
}
export default function FirebasePanel({
  config,
  showOriginal,
  signup,
  forgot,
  next,
}: {
  config: Config;
  showOriginal: boolean;
  signup: boolean;
  forgot: boolean;
  next: string;
}) {
  const [name, setName] = useState(""),
    [email, change] = useState(""),
    [password, update] = useState(""),
    [visible, show] = useState(false),
    [terms, accept] = useState(false),
    [busy, wait] = useState(""),
    [error, fail] = useState(""),
    [pending, verify] = useState<User | null>(null),
    [note, say] = useState(""),
    [cooldown, tick] = useState(0),
    [resetSent, reset] = useState(false);
  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => tick(cooldown - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);
  const suffix = "?next=" + encodeURIComponent(next);
  const invalid = !!email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const feedback = (
    <>
      {error && (
        <div role="alert" className="authAlert">
          {error}
        </div>
      )}
      {note && <p role="status">{note}</p>}
    </>
  );
  async function run(action: "google" | "email" | "check" | "resend") {
    if (busy || (cooldown > 0 && action === "resend")) return;
    fail("");
    say("");
    if (signup && !terms) {
      fail("Accept the terms to continue.");
      document.getElementById("firebase-consent")?.focus();
      return;
    }
    wait(action);
    let sendingVerification = false;
    try {
      const auth = authFor(config);
      // Firebase's hosted email actions do not require a custom return URL.
      if (forgot) {
        await sendPasswordResetEmail(auth, email.trim());
        reset(true);
        return;
      }
      let user: User;
      if (action === "google") {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });
        user = (await signInWithPopup(auth, provider)).user;
      } else if (pending) {
        await reload(pending);
        user = auth.currentUser || pending;
      } else if (signup) {
        user = (
          await createUserWithEmailAndPassword(auth, email.trim(), password)
        ).user;
        update("");
        verify(user);
        const displayName = name.trim().slice(0, 36);
        if (displayName)
          await updateProfile(user, { displayName }).catch(() => {});
      } else
        user = (await signInWithEmailAndPassword(auth, email.trim(), password))
          .user;
      update("");
      if (!user.emailVerified) {
        verify(user);
        if (action === "resend" || (!pending && signup && action === "email")) {
          sendingVerification = true;
          await sendEmailVerification(user);
          tick(60);
          say(
            "Verification email requested. Check your inbox and spam folder.",
          );
        } else if (action === "check")
          fail(
            "Still waiting for confirmation. Open the newest verification link first.",
          );
        else
          say(
            "If you don’t have a verification link, choose Send verification email below.",
          );
        return;
      }
      const token = await user.getIdToken(true);
      const res = await fetch("/api/account/firebase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, next }),
      });
      const data = await res.json();
      if (!res.ok) {
        fail(data.error || "Couldn’t verify your session.");
        return;
      }
      await signOut(auth).catch(() => {});
      location.replace(data.redirect);
    } catch (e) {
      const code = (e as { code?: string })?.code || "";
      if (code === "auth/too-many-requests" && sendingVerification) tick(60);
      fail(
        code === "auth/invalid-credential" && !showOriginal
          ? "Check your email and password, or request a password reset."
          : sendingVerification
            ? "Your account exists, but we couldn’t confirm that the email was sent. " +
              message(code)
            : message(code),
      );
    } finally {
      wait("");
    }
  }
  if (pending)
    return (
      <>
        <h1>Verify your email</h1>
        <p>
          Use the verification link for <strong>{pending.email}</strong>, then
          return here to finish signing in. You won’t need a code.
        </p>
        {feedback}
        <button
          disabled={!!busy}
          className="primary"
          onClick={() => run("check")}
        >
          <CheckCircle size={17} />
          {busy === "check" ? "Checking…" : "I’ve verified my email"}
        </button>
        <button
          disabled={!!busy || cooldown > 0}
          className="secondary"
          onClick={() => run("resend")}
        >
          <RefreshCw size={16} />
          {busy === "resend"
            ? "Sending…"
            : cooldown
              ? "Resend in " + cooldown + "s"
              : "Send verification email"}
        </button>
        <a className="authBottom" href={"/login" + suffix}>
          Back to sign in
        </a>
      </>
    );
  if (resetSent)
    return (
      <>
        <h1>Check your inbox</h1>
        <p>
          If the address is registered, use the reset link in your email. Return
          to sign in with your new password.
        </p>
        <a className="primary" href={"/login" + suffix}>
          Back to sign in
        </a>
      </>
    );
  return (
    <>
      <h1>
        {forgot
          ? "Reset your password"
          : signup
            ? "Create your account"
            : "Welcome back"}
      </h1>
      <p>
        {forgot
          ? "Request a reset link for your Firebase account."
          : signup
            ? "Save your watchlists and research in a private workspace."
            : "Choose the method you used to create your account."}
      </p>
      {!forgot && <Passkey signup={signup} next={next} />}
      {signup && (
        <label className="consent">
          <input
            id="firebase-consent"
            form="firebase-email"
            type="checkbox"
            checked={terms}
            required
            onChange={(e) => accept(e.target.checked)}
          />
          <span>
            I accept the{" "}
            <a href="/docs#terms" target="_blank" rel="noopener">
              terms
            </a>{" "}
            and understand that Prysm is for education.
          </span>
        </label>
      )}
      {!forgot && (
        <>
          <button
            className="secondary googleAuth"
            disabled={!!busy}
            onClick={() => run("google")}
          >
            <GoogleMark />
            {busy === "google" ? "Opening Google…" : "Continue with Google"}
          </button>
          <small className="r3or">or use email</small>
        </>
      )}
      <form
        id="firebase-email"
        onSubmit={(e) => {
          e.preventDefault();
          if (!invalid) void run("email");
        }}
      >
        {signup && (
          <label className="r3float">
            <input
              name="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder=" "
              autoComplete="name"
              aria-label="Full name"
              required
              maxLength={36}
            />
            <span>Full name</span>
          </label>
        )}
        <label className="r3float">
          <input
            required
            name="email"
            type="email"
            value={email}
            onChange={(e) => change(e.target.value)}
            autoComplete="email"
            aria-label="Email address"
            aria-invalid={invalid}
            placeholder=" "
          />
          <span>Email address</span>
          {invalid && (
            <small className="down">Enter a complete email address.</small>
          )}
        </label>
        {!forgot && (
          <label>
            <span className="pass r3float">
              <input
                required
                type={visible ? "text" : "password"}
                value={password}
                onChange={(e) => update(e.target.value)}
                autoComplete={signup ? "new-password" : "current-password"}
                aria-label="Password"
                minLength={signup ? 10 : 1}
                placeholder=" "
              />
              <span>Password</span>
              <button
                type="button"
                className="icon"
                aria-label={visible ? "Hide password" : "Show password"}
                onClick={() => show(!visible)}
              >
                {visible ? <EyeOff /> : <Eye />}
              </button>
            </span>
            {signup && <small>Use at least 10 characters.</small>}
          </label>
        )}
        {!signup && !forgot && (
          <a className="quietlink" href={"/forgot-password" + suffix}>
            Forgot password?
          </a>
        )}
        {feedback}
        <button className="primary" disabled={!!busy}>
          {busy === "email"
            ? "Please wait…"
            : forgot
              ? "Send reset email"
              : signup
                ? "Create account"
                : "Sign in"}
          <ArrowRight size={17} />
        </button>
      </form>
      <p className="authBottom">
        {signup || forgot ? (
          <a href={"/login" + suffix}>Back to sign in</a>
        ) : (
          <>
            New to Prysm? <a href={"/signup" + suffix}>Create an account</a>
          </>
        )}
      </p>
      {showOriginal && (
        <div className="authNote">
          <span>
            Already have a workspace or subscription on Supabase?{" "}
            <a href={"/login" + suffix + "&provider=supabase"}>
              Sign in to your original account
            </a>{" "}
            to keep using it.
          </span>
        </div>
      )}
    </>
  );
}
