"use client";
import { Plans, OfferBar } from "../components/memberships";
import type { Catalog, Plan } from "../lib/billing";
import { useState, useRef, useEffect } from "react";
import { HeroLight, Count, Story } from "../components/motion";
import {
  ArrowRight,
  ArrowUpRight,
  ArrowDown,
  ShieldCheck,
  Activity,
  History,
  Star,
  ScanLine,
  BookOpen,
  BadgeCheck,
  LockKeyhole,
  ChevronDown,
  Sparkles,
  PanelTop,
  Menu as Bars,
  X,
} from "lucide-react";
import { Brand, Theme } from "../components/theme";
import { Menu } from "../components/public";

import { WindowFrame } from "../components/window";

import { Prism, useRecords } from "../components/snapshot";
const features = [
  [
    Activity,
    "Live markets",
    "Look up US stocks and crypto by ticker or name. Inspect timestamps, daily volume and price ranges.",
    "/app/markets",
  ],
  [
    ScanLine,
    "Chart reader",
    "Read labels from a screenshot and compare them with a sourced quote.",
    "/app/analyst",
  ],
  [
    History,
    "Market replay",
    "Step through the archive one session at a time and see what was visible then.",
    "/app?mode=replay",
  ],
  [
    Star,
    "Watchlists",
    "Keep the symbols you follow together across devices.",
    "/app/watchlist",
  ],
  [
    BookOpen,
    "Private notebook",
    "Save a chart explanation or add a dated observation of your own.",
    "/app/notebook",
  ],
  [
    LockKeyhole,
    "Locked records",
    "Check a snapshot against its original fingerprint and download it as a card.",
    "/scorecard",
  ],
] as const;
const faqs = [
  [
    "Is Prysm free?",
    "Yes. Verify your email to start free with 60 AI questions and 10 chart uploads per day. Pro and Elite increase those limits.",
  ],
  [
    "How is a subscription verified?",
    "Choose ETB for CBE, Telebirr or other supported banks, or USD for international cards. Prysm checks the transaction with Chapa before activating your plan. Renewals are manual.",
  ],
  [
    "How fresh are the prices?",
    "Coinbase updates arrive in one-second batches when trades occur. Nasdaq quotes refresh every 30 seconds and may be delayed. Open a symbol to check the source and time.",
  ],
  [
    "What does the AI see?",
    "The analyst receives your question and selected market record. For uploaded charts, text recognition extracts labels for you to check. Saved chart images stay in this browser.",
  ],
  [
    "How do I verify a record?",
    "Open the Scorecard, choose a locked record and select Verify lock. Prysm checks whether the stored data still matches its original fingerprint.",
  ],
  [
    "Can I place orders here?",
    "Prysm is an educational market reader. It does not handle orders, funds or brokerage accounts.",
  ],
];
function Later({ children }: { children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null),
    [on, show] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          show(true);
          io.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    io.observe(root.current!);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={root} style={{ minHeight: 340 }}>
      {on && children}
    </div>
  );
}
function Proof({ stats = false }: { stats?: boolean }) {
  const { archive } = useRecords(),
    row = archive?.rows[stats ? 0 : 1] || archive?.rows[0];
  return (
    <>
      {stats && (
        <div className="r3numbers">
          {archive ? <Count value={archive.count} /> : "…"}{" "}
          <small>locked records across {archive?.symbols || "—"} assets</small>
        </div>
      )}
      {row ? (
        <Prism row={row} />
      ) : (
        <p>{archive ? "No records yet." : "Checking the public archive…"}</p>
      )}
      <a className="r3link" href="/scorecard">
        Open scorecard <ArrowRight size={16} />
      </a>
    </>
  );
}
export default function Home({
  cfg,
  plan,
}: {
  cfg: Catalog;
  plan: Plan | null;
}) {
  const [menu, open] = useState(false),
    member = !!plan;
  return (
    <div className="r3home">
      <OfferBar cfg={cfg} />
      <div className="r3nav">
        <div className="r3bound">
          <Brand />
          <div className={"r3links" + (menu ? " show" : "")}>
            <Menu />
            <a href="/app/markets" onClick={() => open(false)}>
              Markets
            </a>
            <a href="/scorecard">Scorecard</a>
            <a href="/pricing" onClick={() => open(false)}>
              Pricing
            </a>
            <a href="/docs">Docs</a>
          </div>
          <div className="r3actions">
            <Theme />
            {!member && <a href="/login">Sign in</a>}
            <a href={member ? "/app" : "/signup"} className="primary">
              {member ? "Open workspace" : "Start free"}{" "}
              <ArrowRight size={16} />
            </a>
            <button
              className="r3hamb"
              aria-label="Menu"
              onClick={() => open(!menu)}
              aria-expanded={menu}
            >
              {menu ? <X /> : <Bars />}
            </button>
          </div>
        </div>
      </div>
      <div role="main">
        <div className="r3hero">
          <HeroLight />
          <div className="r3intro">
            <a href="/app/analyst" className="r3badge">
              <Sparkles size={14} /> AI-powered market insights{" "}
              <ArrowUpRight size={14} />
            </a>
            <h1 aria-label="See through every trade.">
              <span>
                <em>See</em> <em>through</em>
              </span>{" "}
              <span>
                <em>every</em> <em>trade.</em>
              </span>
            </h1>
            <p>
              Follow live markets, ask AI about a chart and trace every answer
              back to its source.
            </p>
            <div className="r3ctas">
              <a className="primary" href={member ? "/app" : "/signup"}>
                {member ? "Open workspace" : "Start free"}{" "}
                <ArrowRight size={18} />
              </a>
              <a href="#how" className="secondary">
                How it works <ArrowDown size={16} />
              </a>
            </div>
            <div className="r3tags">
              <BadgeCheck size={15} /> Free with a verified account
            </div>
          </div>
          <WindowFrame tape />
        </div>
        <div className="r3providers">
          <small>Data from</small> <b>Coinbase</b> <b>Nasdaq</b> <b>Kraken</b>{" "}
          <b>Stock Analysis</b>
        </div>
        <div className="r3bound r3sections">
          <section id="how">
            <div className="r3kicker">HOW IT WORKS</div>
            <h2>From signup to your first insight.</h2>
            <div className="r3stepshome">
              {["Verify your email", "Build a watchlist", "Ask Prysm AI"].map(
                (t, i) => (
                  <div key={t}>
                    <small>0{i + 1}</small>
                    <h3>{t}</h3>
                    <p>
                      {
                        [
                          "Create a free account and open the confirmation link in your inbox.",
                          "Pick the assets you follow. Prysm syncs your list across devices.",
                          "Explore a chart, check the source behind an answer and save it to your notebook.",
                        ][i]
                      }
                    </p>
                  </div>
                ),
              )}
            </div>
          </section>
          <Story />
          <section>
            <div className="r3kicker">
              <ShieldCheck size={16} /> SCORECARD
            </div>
            <h2>A record you can verify.</h2>
            <Later>
              <Proof stats />
            </Later>
          </section>
          <section>
            <div className="r3kicker">
              <PanelTop size={16} /> TOOLKIT
            </div>
            <h2>Keep your research together.</h2>
            <div className="r3bento">
              {features.map(([Icon, k, t, url]) => (
                <a href={url} key={k}>
                  <Icon />
                  <h3>{k}</h3>
                  <p>{t}</p>
                  <ArrowUpRight />
                </a>
              ))}
            </div>
          </section>
          <section id="plans">
            <Plans inline cfg={cfg} plan={plan} />
          </section>
          <section id="faq">
            <div className="r3kicker">FAQ</div>
            <h2>Common questions</h2>
            {faqs.map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <ChevronDown size={18} />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </section>
          <section className="r3end">
            <h2>See through every trade.</h2>
            <a className="primary" href={member ? "/app" : "/signup"}>
              {member ? "Open workspace" : "Start free"}{" "}
              <ArrowRight size={17} />
            </a>
          </section>
          <footer>
            <Brand />
            <a href="/docs">Help &amp; privacy</a>
            <a href="/status">Data status</a>
            {!member && <a href="/login">Sign in</a>}
            <small>
              For education only. AI can make mistakes. Quotes may be delayed.
              Trading involves risk of loss.
            </small>
          </footer>
        </div>
      </div>
    </div>
  );
}
