"use client";
import { useEffect, useRef, useState } from "react";
import Script from "next/script";
type Identity = {
  initialize: (settings: {
    client_id: string;
    nonce: string;
    auto_select: false;
    callback: (result: { credential: string }) => void;
  }) => void;
  renderButton: (
    el: HTMLElement,
    settings: {
      theme: string;
      size: string;
      text: string;
      shape: string;
      width: number;
    },
  ) => void;
};
async function send(body: object) {
  const r = await fetch("/api/account/google", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.error);
  return data;
}
export function GoogleLogin({
  clientId,
  signup,
  next,
}: {
  clientId: string;
  signup: boolean;
  next: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [loaded, ready] = useState(false),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const target = useRef(next);
  useEffect(() => {
    target.current = next;
  }, [next]);
  useEffect(() => {
    if (!loaded) return;
    let stopped = false;
    const google = (
      window as Window & { google?: { accounts: { id: Identity } } }
    ).google;
    const el = root.current;
    if (!google || !el) return;
    async function verify({ credential }: { credential: string }) {
      if (stopped) return;
      wait(true);
      try {
        const data = await send({
          action: "verify",
          token: credential,
          next: target.current,
        });
        location.replace(data.redirect);
      } catch {
        fail("We couldn’t verify Google sign-in. Reload to try again.");
        wait(false);
      }
    }
    send({ action: "start" })
      .then(({ nonce }) => {
        if (stopped) return;
        google.accounts.id.initialize({
          client_id: clientId,
          nonce,
          callback: verify,
          auto_select: false,
        });
        google.accounts.id.renderButton(el, {
          theme: "outline",
          size: "large",
          text: signup ? "signup_with" : "signin_with",
          shape: "rectangular",
          width: Math.min(395, el.clientWidth),
        });
      })
      .catch(() => {
        if (!stopped) fail("Google sign-in is temporarily unavailable.");
      });
    return () => {
      stopped = true;
      el.replaceChildren();
    };
  }, [loaded, clientId, signup]);
  return (
    <div className="gisLogin">
      <Script
        src="https://accounts.google.com/gsi/client"
        onReady={() => ready(true)}
        onError={() =>
          fail("Google sign-in couldn’t load. Check your connection.")
        }
      />
      <div ref={root} hidden={!!error || busy} />
      {busy && <small role="status">Verifying your account…</small>}
      {signup && !error && (
        <small>
          By signing up with Google you accept the{" "}
          <a href="/docs#terms">terms</a>.
        </small>
      )}
      {error && <small role="alert">{error}</small>}
    </div>
  );
}
