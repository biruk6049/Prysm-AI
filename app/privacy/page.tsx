import { Public } from "../../components/public";

export const metadata = {
  title: "Privacy Policy · Prysm",
  description:
    "How Prysm collects, uses, protects, and deletes account, workspace, payment, and AI analysis data.",
};

export default function PrivacyPage() {
  return (
    <Public title="Privacy Policy">
      <p>
        <strong>Effective date:</strong> December 28, 2026
      </p>
      <p>
        Prysm respects your privacy and handles account, market workspace, and
        payment information transparently. This policy explains what data we
        collect, how it is processed, and the choices you have.
      </p>

      <h2>1. Information We Collect</h2>
      <ul>
        <li>
          <strong>Account information:</strong> Depending on the sign-in method
          you choose (Firebase Authentication, Google Sign-In, Supabase, or a
          device passkey), we store your account identifier, verified email
          address (if provided), and display name.
        </li>
        <li>
          <strong>Workspace &amp; usage data:</strong> Your watchlist symbols,
          notes, saved insights, AI conversation context, daily question counts,
          and chart upload counts.
        </li>
        <li>
          <strong>Chart images:</strong> Screenshots you upload or paste for
          technical analysis are transmitted to the configured vision-language
          AI model to generate your response. Saved chart library entries stay
          locally in your browser&apos;s IndexedDB on your device.
        </li>
        <li>
          <strong>Payment references:</strong> When you subscribe via PayPal
          (international USD) or Telebirr (Ethiopia ETB), we record your plan,
          amount, currency, billing status, and the transaction reference you
          submit. Prysm never collects or stores your card number, bank PIN, or
          mobile money password.
        </li>
      </ul>

      <h2>2. How We Use Information</h2>
      <ul>
        <li>To authenticate your account and enforce secure session cookies.</li>
        <li>
          To display live or delayed market quotes alongside AI-assisted
          analysis.
        </li>
        <li>
          To manage subscription status, manual renewals, and daily usage
          limits.
        </li>
        <li>
          To prevent abuse, prompt injection, rate-limit violations, and
          unauthorized access.
        </li>
      </ul>

      <h2>3. Third-Party Services</h2>
      <p>
        Depending on deployment configuration, Prysm interacts with third-party
        providers strictly to deliver core functionality:
      </p>
      <ul>
        <li>
          <strong>Authentication:</strong> Firebase Authentication, Google
          Identity Services, Supabase Auth, and WebAuthn passkeys.
        </li>
        <li>
          <strong>AI Inference:</strong> NVIDIA NIM, OpenAI, or Anthropic APIs
          (server-side only; API keys are never exposed to the browser).
        </li>
        <li>
          <strong>Market Data:</strong> External market quote and historical
          candle feeds used to ground responses. Day Trader retrieves market and public records
          from Yahoo Finance, FINRA, USAspending, LDA.gov, the House Clerk and, when configured,
          SEC EDGAR. Requests may include a stock symbol or company name.
        </li>
        <li>
          <strong>Payments:</strong> PayPal (international USD) and Telebirr
          (Ethiopia ETB), or Chapa when configured by the operator.
        </li>
      </ul>

      <h2>4. Cookies &amp; Local Storage</h2>
      <p>
        Prysm uses strictly necessary HTTP-only session cookies to keep you
        signed in and protect against cross-site request forgery. Local browser
        storage and IndexedDB hold preferences, dismissed banners, local workspace
        data, saved charts and confirmed Day Trader paper tickets. Clearing site data
        deletes the local paper journal.
      </p>

      <h2>5. Security &amp; Retention</h2>
      <p>
        All provider API keys remain on the server. Session tokens are hashed
        before storage. You can clear your chat history or workspace notes at
        any time, and request full account deletion by contacting us.
      </p>

      <h2>6. Your Rights &amp; Contact</h2>
      <p>
        To request access to, correction of, or deletion of your account data,
        contact <a href="mailto:biruk5868@gmail.com">biruk5868@gmail.com</a>.
      </p>
      <p>
        <a className="quietlink" href="/terms">
          Terms of Service →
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
