"use client";
import { useEffect, useState } from "react";
import { Brand, Theme } from "../../components/theme";
import { safePath } from "../../lib/paths";
import { assets, start } from "../../lib/market";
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
    [answers, choose] = useState(["Getting started", "Reading charts", "Both"]),
    [watch, setWatch] = useState(assets.slice(0, 6)),
    [step, go] = useState(0),
    [error, fail] = useState("");
  useEffect(() => {
    fetch("/api/account")
      .then((r) => r.json())
      .then((v) => (v.user ? login(v.user) : location.replace("/login")))
      .catch(() => fail("Reload to reconnect."));
  }, []);
  async function save() {
    const r = await fetch("/api/workspace", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        owner: owner.id,
        revision: 0,
        state: {
          watch,
          preferences: answers,
          day: start,
          s: watch[0],
          name: owner.user_metadata.display_name || "Member",
        },
      }),
    });
    if (r.ok || r.status === 409) {
      const next = new URLSearchParams(location.search).get("next") || "";
      location.replace(safePath(next));
    } else fail("Could not save. Please try again.");
  }
  return (
    <div className="public">
      <div className="authnav row between">
        <Brand />
        <Theme />
      </div>
      <div className="setup panel">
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
            disabled={!owner || !watch.length}
            onClick={() => (step === 3 ? save() : go(step + 1))}
          >
            {step === 3 ? "Open dashboard" : "Continue"}
          </button>
        </div>
      </div>
    </div>
  );
}
