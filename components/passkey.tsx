"use client";
import { useState } from "react";
import { Fingerprint, ArrowRight, ShieldCheck } from "lucide-react";
import {
  startAuthentication,
  startRegistration,
} from "@simplewebauthn/browser";

export function Passkey({ signup, next }: { signup: boolean; next: string }) {
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const [unsupported, setUnsupported] = useState(false);
  const [name, setName] = useState("");
  const [terms, accept] = useState(false);

  async function submit() {
    if (busy) return;
    fail("");
    if (
      !window.PublicKeyCredential ||
      !window.isSecureContext ||
      window.self !== window.top
    ) {
      setUnsupported(true);
      fail("Open Prysm in a full browser tab to use your device’s passkeys.");
      return;
    }
    if (signup && !expanded) {
      setExpanded(true);
      return;
    }
    if (signup && (!terms || !name.trim())) {
      fail("Enter your display name and accept the terms.");
      return;
    }
    setBusy(true);
    async function post(body: object) {
      const response = await fetch("/api/account/passkey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) {
        fail(data.error || "Sign-in failed. Please try again.");
        return null;
      }
      return data;
    }
    try {
      const start = await post({
        action: signup ? "register" : "login",
        name,
        accepted: terms,
      });
      if (!start) return;
      const credential = signup
        ? await startRegistration({ optionsJSON: start.options })
        : await startAuthentication({ optionsJSON: start.options });
      const result = await post({ action: "verify", credential, next });
      if (result) location.replace(result.redirect);
    } catch (e) {
      const code = e instanceof Error ? e.name : "";
      fail(
        code === "NotAllowedError" || code === "AbortError"
          ? signup
            ? "Passkey creation was cancelled. Try again when you’re ready."
            : "No passkey was selected. If you’re new, create a passkey first."
          : code === "SecurityError" || code === "NotSupportedError"
            ? "Open the original Prysm link in a browser that supports passkeys."
            : "Couldn’t reach your device or Prysm. Try again in a full browser tab.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="pkArea">
      {expanded && (
        <div className="pkCreate">
          <p>
            <ShieldCheck size={16} /> This creates a separate workspace. Keep
            your passkey saved to sign in again.
          </p>
          <label className="r3float">
            <input
              aria-label="Display name"
              autoComplete="nickname"
              maxLength={36}
              placeholder=" "
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void submit();
              }}
            />
            <span>Display name</span>
          </label>
          <label className="consent">
            <input
              type="checkbox"
              checked={terms}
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
        </div>
      )}
      <button
        type="button"
        className="primary pkAction"
        disabled={busy}
        onClick={() => void submit()}
      >
        <Fingerprint size={21} />
        {busy
          ? "Check your device…"
          : expanded
            ? "Save passkey and continue"
            : signup
              ? "Create with a passkey"
              : "Sign in with a passkey"}
        <ArrowRight size={17} />
      </button>
      {expanded ? (
        <button
          type="button"
          disabled={busy}
          className="pkCancel"
          onClick={() => {
            setExpanded(false);
            fail("");
          }}
        >
          Cancel
        </button>
      ) : (
        <small>
          Use your fingerprint, face or device PIN. No email code needed.
        </small>
      )}
      {error && (
        <div className="authAlert" role="alert">
          {error}{" "}
          {unsupported ? (
            <a href={location.href} target="_blank" rel="noopener">
              Open in a new tab
            </a>
          ) : (
            !signup && (
              <a href={"/signup?next=" + encodeURIComponent(next)}>
                Create a passkey
              </a>
            )
          )}
        </div>
      )}
    </div>
  );
}
