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
      <footer
        style={{
          maxWidth: 960,
          margin: "24px auto 40px",
          padding: "16px 24px 0",
          borderTop: "1px solid var(--line, rgba(128,128,128,0.22))",
          display: "flex",
          flexWrap: "wrap",
          gap: "12px 20px",
          justifyContent: "space-between",
          fontSize: 13,
          opacity: 0.8,
        }}
      >
        <span>© {new Date().getFullYear()} Prysm · Informational market analysis</span>
        <span style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
          <a href="/privacy">Privacy Policy</a>
          <a href="/terms">Terms of Service</a>
          <a href="/disclaimer">Risk Disclaimer</a>
          <a href="/refunds">Refund Policy</a>
        </span>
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
            ["Reasoning Ledger", "/app/ledger"],
            ["Verify Lock", "/scorecard"],
            ["Data status", "/status"],
            ["Pricing", "/pricing"],
            ["Help", "/docs"],
            ["Privacy", "/privacy"],
            ["Terms", "/terms"],
            ["Risk Disclaimer", "/disclaimer"],
            ["Refunds", "/refunds"],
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
