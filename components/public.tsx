"use client";
import { useState } from "react";
import { Brand, Theme } from "./theme";
import { ChevronDown, ArrowRight } from "lucide-react";
export function Public({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="public">
      <div className="authnav row between">
        <Brand />
        <div className="row">
          <Theme />
          <a href="/signup" className="secondary">
            Start free
          </a>
          <a className="primary" href="/login">
            Sign in
          </a>
        </div>
      </div>
      <div className="paper">
        <h1>{title}</h1>
        {children}
      </div>
      <footer className="bound">
        For education only. Trading involves risk of loss.
      </footer>
    </div>
  );
}
export function Menu() {
  const [open, toggle] = useState(false);
  return (
    <div
      className="product"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) toggle(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") toggle(false);
      }}
    >
      <button
        className="row"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        Product <ChevronDown size={14} />
      </button>
      {open && (
        <div className="flyout">
          {[
            ["Markets", "/app/markets"],
            ["AI Analyst", "/app/analyst"],
            ["Replay", "/app?mode=replay"],
            ["Verify Lock", "/scorecard"],
            ["Data status", "/status"],
            ["Pricing", "/pricing"],

            ["Help", "/docs"],
          ].map(([k, u]) => (
            <a key={k} href={u}>
              {k}
              <ArrowRight size={15} />
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
