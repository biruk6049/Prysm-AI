import { Public } from "../../components/public";

export const metadata = {
  title: "Financial Risk & AI Disclaimer · Prysm",
  description:
    "Important risk disclosures regarding market data, AI-generated analysis, and trading decisions.",
};

export default function DisclaimerPage() {
  return (
    <Public title="Financial Risk & AI Disclaimer">
      <p>
        <strong>Effective date:</strong> December 28, 2026
      </p>
      <p>
        Please read this disclaimer carefully before relying on any market
        information, chart comparison, or AI-generated commentary inside Prysm.
      </p>

      <h2>1. Informational Purposes Only</h2>
      <p>
        All content produced by Prysm — including market snapshots, bullish and
        bearish viewpoints, chart interpretations, and risk notes — is provided
        strictly for educational and informational purposes. It does not
        constitute personalized financial, investment, legal, or tax advice, nor
        a solicitation to buy or sell any security or digital asset.
      </p>

      <h2>2. Risk of Financial Loss</h2>
      <p>
        Trading stocks, cryptocurrencies, and other financial instruments
        involves substantial risk of loss and is not suitable for every person.
        Past price behavior and historical candle patterns do not guarantee
        future results. You are solely responsible for your own trading
        decisions, position sizing, and risk management.
      </p>

      <h2>3. Market Data Accuracy &amp; Latency</h2>
      <p>
        Quotes and historical candles are sourced from external providers and
        may be delayed, cached, incomplete, or temporarily unavailable. Always
        verify prices and order execution levels directly with your regulated
        broker or exchange before acting.
      </p>

      <h2>4. AI Model Limitations</h2>
      <p>
        AI responses (including vision-language analysis of uploaded chart
        screenshots) are probabilistic software outputs. Models can misread
        compressed axis labels, overlook news events, or produce inaccurate
        reasoning. Treat AI analysis as a structured second opinion to verify
        independently — never as an automated trading directive.
      </p>

      <h2>5. Contact</h2>
      <p>
        Questions about this disclosure may be directed to{" "}
        <a href="mailto:biruk5868@gmail.com">biruk5868@gmail.com</a>.
      </p>
      <p>
        <a className="quietlink" href="/privacy">
          Privacy Policy →
        </a>{" "}
        ·{" "}
        <a className="quietlink" href="/terms">
          Terms of Service →
        </a>{" "}
        ·{" "}
        <a className="quietlink" href="/refunds">
          Refund Policy →
        </a>
      </p>
    </Public>
  );
}
