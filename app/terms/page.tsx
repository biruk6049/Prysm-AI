import { Public } from "../../components/public";

export const metadata = {
  title: "Terms of Service · Prysm",
  description:
    "Terms governing access to Prysm market research tools, AI analysis, and memberships.",
};

export default function TermsPage() {
  return (
    <Public title="Terms of Service">
      <p>
        <strong>Effective date:</strong> December 28, 2026
      </p>
      <p>
        By accessing or using Prysm, you agree to these Terms of Service. If you
        do not agree, please do not use the platform.
      </p>

      <h2>1. Service Description</h2>
      <p>
        Prysm provides market data views, chart screenshot comparison tools,
        AI-assisted market analysis, and workspace note-taking features. Prysm
        is an informational software tool and is not a broker, dealer, exchange,
        custodian, or registered financial advisor.
      </p>

      <h2>2. Accounts &amp; Security</h2>
      <ul>
        <li>
          You must provide accurate information and maintain the security of
          your sign-in credentials, email account, and passkey devices.
        </li>
        <li>
          You are responsible for activity conducted under your authenticated
          session.
        </li>
        <li>
          You must not attempt to bypass authentication, rate limits, usage
          quotas, or security controls.
        </li>
      </ul>

      <h2>3. Acceptable Use</h2>
      <p>You agree not to use Prysm to:</p>
      <ul>
        <li>Violate any applicable law or financial regulation.</li>
        <li>
          Upload malicious files, automated scraping scripts, or illegal
          content.
        </li>
        <li>
          Redistribute or resell Prysm&apos;s interface, code, or API access
          without permission.
        </li>
      </ul>

      <h2>4. Subscriptions &amp; Payments</h2>
      <p>
        Paid tiers (Pro and Elite) expand daily AI question and chart upload
        limits. Memberships use <strong>manual renewal</strong> with no
        automatic recurring charges. International payments (USD) are accepted
        via PayPal and Ethiopian payments (ETB) via Telebirr, as detailed on our{" "}
        <a href="/app/billing">billing page</a> and{" "}
        <a href="/refunds">Refund Policy</a>.
      </p>

      <h2>5. No Warranty &amp; Limitation of Liability</h2>
      <p>
        Prysm is provided &quot;as is&quot; without warranties of uninterrupted
        uptime, data completeness, or financial outcomes. Market feeds and AI
        outputs may contain delays, omissions, or errors. To the fullest extent
        permitted by law, Prysm and its operator are not liable for trading
        losses or indirect damages arising from use of the platform.
      </p>

      <h2>6. Changes &amp; Contact</h2>
      <p>
        We may update these terms as features evolve. Material changes will be
        reflected by updating the effective date above. Questions can be sent to{" "}
        <a href="mailto:biruk5868@gmail.com">biruk5868@gmail.com</a>.
      </p>
      <p>
        <a className="quietlink" href="/privacy">
          Privacy Policy →
        </a>{" "}
        ·{" "}
        <a className="quietlink" href="/disclaimer">
          Risk Disclaimer →
        </a>{" "}
        ·{" "}
        <a className="quietlink" href="/refunds">
          Refund Policy →
        </a>
      </p>
    </Public>
  );
}
