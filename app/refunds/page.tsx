import { Public } from "../../components/public";

export const metadata = {
  title: "Billing & Refund Policy · Prysm",
  description:
    "How Prysm handles PayPal (USD), Telebirr (ETB), manual renewals, payment verification, and refunds.",
};

export default function RefundsPage() {
  return (
    <Public title="Billing & Refund Policy">
      <p>
        <strong>Effective date:</strong> December 28, 2026
      </p>

      <h2>1. Accepted Payment Methods</h2>
      <p>
        Check <a href="/app/billing">My subscription</a> for available methods.
        Only send a payment when checkout is available and shows instructions for your plan.
      </p>
      <ul>
        <li>
          <strong>International (USD) — PayPal:</strong> Use the receiving account
          shown at checkout and submit your PayPal transaction ID for verification.
        </li>
        <li>
          <strong>Ethiopia (ETB) — Telebirr:</strong> Use the QR code or number
          shown at checkout, then submit your Telebirr transaction
          reference for verification.
        </li>
      </ul>

      <h2>2. Manual Renewal</h2>
      <p>
        All paid memberships (Pro and Elite) renew manually. Prysm never stores
        card details or automatically charges your PayPal or Telebirr account.
      </p>

      <h2>3. Verification &amp; Activation</h2>
      <p>
        Direct PayPal and Telebirr transfers are verified manually against the
        receiving account before paid quotas are activated. Keep your receipt or
        transaction reference number until your plan displays as active. Avoid
        sending duplicate payments while a transfer is pending review.
      </p>

      <h2>4. Refund Eligibility</h2>
      <ul>
        <li>
          <strong>Duplicate payments:</strong> Accidental duplicate transfers
          are refunded in full upon verification.
        </li>
        <li>
          <strong>Technical issues:</strong> If a verified technical outage
          prevents you from accessing paid features within 7 days of activation,
          contact us for a full or prorated refund.
        </li>
        <li>
          <strong>Non-refundable items:</strong> Completed billing periods
          that were actively used are generally non-refundable once past the
          7-day window.
        </li>
      </ul>

      <h2>5. Requesting Support or a Refund</h2>
      <p>
        Email <a href="mailto:biruk5868@gmail.com">biruk5868@gmail.com</a> with
        your Prysm account email, payment method (PayPal or Telebirr), amount,
        date, and transaction reference ID.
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
        <a className="quietlink" href="/disclaimer">
          Risk Disclaimer →
        </a>
      </p>
    </Public>
  );
}
