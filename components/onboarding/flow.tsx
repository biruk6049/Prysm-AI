"use client";
import { useState, type ReactNode } from "react";
import { ArrowRight, Bell, ChartCandlestick, Palette, Sparkles, X, Check } from "lucide-react";

const steps: Array<{ id: number; title: string; body: string; icon: ReactNode }> = [
  { id: 1, title: "Welcome to Prysm", body: "Four quick setup steps. You can pause and resume anytime.", icon: <Sparkles /> },
  { id: 2, title: "Appearance & language", body: "Choose theme, language, time zone, and compact tables.", icon: <Palette /> },
  { id: 3, title: "Markets & risk", body: "Pick default market, chart style, and paper-trade risk limits.", icon: <ChartCandlestick /> },
  { id: 4, title: "Notifications & privacy", body: "Set up alerts, quiet hours, and sharing choices.", icon: <Bell /> },
];

export function OnboardingFlow({
  step,
  complete,
}: {
  step: number;
  complete: () => void;
}) {
  const current = steps[step - 1];
  if (!current) return null;
  const [done, setDone] = useState(false);
  return (
    <section className="onboard panel">
      <div className="row between">
        <div className="row">
          <span className="stepBadge">{step} / 4</span>
          <h2>{current.title}</h2>
        </div>
        <button
          className="icon close"
          aria-label="Close onboarding"
          onClick={() => { setDone(false); complete(); }}
        >
          <X size={16} />
        </button>
      </div>
      <div className="row">
        {current.icon}
        <p>{current.body}</p>
      </div>
      <div className="row between">
        <button
          className="primary"
          disabled={done}
          onClick={() => { setDone(true); complete(); }}
        >
          {step < 4 ? <><ArrowRight size={16} /> Continue</> : <><Check size={16} /> Finish</>}
        </button>
        <button className="secondary" onClick={() => { setDone(false); complete(); }}>
          Skip &amp; finish later
        </button>
      </div>
      <small>Educational analysis. Not financial advice.</small>
    </section>
  );
}

export default OnboardingFlow;
