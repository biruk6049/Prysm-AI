"use client";
import { useEffect, useState } from "react";
import { Brand, Theme } from "../../components/theme";
import { safePath } from "../../lib/paths";
import { assets } from "../../lib/market";
const steps = [
  "What’s your experience?",
  "What would you like to learn?",
  "Which markets interest you?",
  "Build your watchlist",
];
const options = [
  ["Getting started", "I know the basics", "Experienced"],
  ["Reading charts", "Understanding price changes", "Comparing market data"],
  ["Crypto", "US stocks", "Both"],
  assets,
];
export default function Page() {
  const [owner, login] = useState<any>(),
    [previous, setPrevious] = useState<Record<string, unknown> | null>(null),
    [saving, setSaving] = useState(false),
    [answers, choose] = useState(["Getting started", "Reading charts", "Both"]),
    [watch, setWatch] = useState(assets.slice(0, 6)),
    [step, go] = useState(0),
    [error, fail] = useState("");
  useEffect(() => {
    fetch("/api/account")
      .then((r) => r.json())
      .then((v) => {
        if (!v.user) return location.replace("/login");
        login(v.user);
        try {
          const state = JSON.parse(
            localStorage.getItem(`prysm:workspace:${v.user.id}`) || "null",
          );
          if (
            state &&
            assets.includes(state.s) &&
            Array.isArray(state.watch) &&
            Array.isArray(state.saved) &&
            Array.isArray(state.notes) &&
            state.name?.trim()
          )
            setPrevious(state);
        } catch {
          // Private browsing may block storage. Cloud setup still works.
        }
      })
      .catch(() => fail("Reload to reconnect."));
  }, []);
  async function save(state = previous) {
    if (!owner || saving) return;
    setSaving(true);
    fail("");
    try {
      const r = await fetch("/api/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          owner: owner.id,
          revision: 0,
          state: state || {
            watch,
            preferences: answers,
            s: watch[0],
            name: owner.user_metadata?.display_name?.trim() || "Member",
          },
        }),
      });
      if (r.status === 401) return location.replace("/login");
      if (!r.ok && r.status !== 409) throw Error();
      const next = new URLSearchParams(location.search).get("next") || "";
      location.replace(safePath(next));
    } catch {
      fail("Could not save. Please try again.");
      setSaving(false);
    }
  }
  return (
    <div className="public">
      <div className="authnav row between">
        <Brand />
        <Theme />
      </div>
      <div className="setup panel">
        {previous ? (
          <>
            <h1>Keep your workspace?</h1>
            <p>
              We found a workspace for this account in this browser. Sync your
              notes, watchlist, saved insights and analyst history to your
              account, or start fresh. Your browser copy stays here.
            </p>
            <p role="alert">{error}</p>
            <div className="choices">
              <button
                className="primary"
                disabled={saving}
                onClick={() => save()}
              >
                {saving ? "Syncing…" : "Sync my workspace"}
              </button>
              <button
                className="secondary"
                disabled={saving}
                onClick={() => setPrevious(null)}
              >
                Start fresh
              </button>
            </div>
          </>
        ) : (
          <>
            <small>STEP 0{step + 1} / 04</small>
            <h1>{steps[step]}</h1>
            <div className="choices">
              {options[step].map((o) => (
                <button
                  className="secondary"
                  key={o}
                  aria-pressed={
                    step === 3 ? watch.includes(o) : answers[step] === o
                  }
                  onClick={() =>
                    step === 3
                      ? setWatch(
                          watch.includes(o)
                            ? watch.filter((v) => v !== o)
                            : [...watch, o],
                        )
                      : choose(answers.map((v, i) => (step === i ? o : v)))
                  }
                >
                  {o}
                </button>
              ))}
            </div>
            <p>{error}</p>
            <div className="row between">
              <button disabled={!step} onClick={() => go(step - 1)}>
                Back
              </button>
              <button
                className="primary"
                disabled={!owner || !watch.length || saving}
                onClick={() => (step === 3 ? save() : go(step + 1))}
              >
                {step === 3 ? "Open dashboard" : "Continue"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
