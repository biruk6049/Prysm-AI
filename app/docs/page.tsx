import { Public } from "../../components/public";
export default function Page() {
  return (
    <Public title="Using Prysm">
      <h2>Sign in to your account</h2>
      <p>
        To start without email, choose Create with a passkey on the signup page.
        Verify with your device, then use the same saved passkey and website
        address to return. Keep access to your device or synced passkey manager.
        Losing your only passkey can lock you out. Prysm stores your public
        credential, never your fingerprint, face or device PIN.
      </p>
      <p>
        On the{" "}
        <a className="quietlink" href="/login">
          sign-in page
        </a>
        , use the provider you registered with. For an original Supabase
        account, select the original account link if shown and use Password to
        avoid requesting another email. When Firebase is connected, choose
        Google or sign in with your verified email and password. Open Firebase’s
        verification link and return to check your status. Accounts and
        subscriptions are separate across providers.
      </p>
      <h2>Read a price</h2>
      <p>
        The price is the latest provider quote. The chart shows candles, which
        group prices over time. The candle body spans open to close and the
        wicks reach the high and low. The overview compares the quote with the
        start of your selected period. The watchlist uses the provider’s daily
        change.
      </p>
      <h2>Replay the archive</h2>
      <p>
        Choose Market replay and select a date in 2024 or 2025. Step one session
        at a time. Stocks use their most recent trading day. The Analyst
        receives data up to the replay date.
      </p>
      <h2>Explore with the keyboard</h2>
      <p>
        Press Ctrl or ⌘ + K to search. Use arrow keys to inspect the focused
        chart and Escape to close a dialog.
      </p>
      <h2>Memberships</h2>
      <p>
        Passkeys and verified email accounts start free. Checkout requires a
        verified email. Compare the daily allowances on the{" "}
        <a className="quietlink" href="/pricing">
          pricing page
        </a>
        . AI and upload counts reset at midnight UTC.
      </p>
      <p>
        When checkout is available, choose ETB for supported Ethiopian banks and
        mobile wallets or USD for international cards. Choose the specific
        method in Chapa. Only provider-confirmed payments activate a
        subscription. Never send Prysm your PIN, password, card details or
        banking codes.
      </p>
      <p>
        Open{" "}
        <a className="quietlink" href="/app/billing">
          My subscription
        </a>{" "}
        to see payment status, access dates and renewal options. Memberships run
        for one month or one year with manual renewal. When your period ends you
        return to Free and keep your saved work.
      </p>
      <h2 id="terms">Terms and privacy</h2>
      <p>
        Prysm is a market research workspace. It provides observations for
        education only. Trading involves risk of loss. Quotes can be delayed and
        AI explanations can be wrong. No money or brokerage accounts are
        handled.
      </p>
      <p>
        Prysm uses session and appearance cookies. At checkout your email,
        payment reference, selected plan and total go to Chapa. Prysm stores the
        reference, amount, method, status and access dates on its server. Your
        notes, saved conversations, settings and watchlists are stored in
        Supabase for existing Supabase accounts and on the Prysm server for
        Firebase and passkey accounts. If a hosted AI provider is configured,
        your question and selected market record are sent to that provider.
        These workspaces are separate. The server tracks daily usage counts and
        processes screenshots temporarily for text recognition. Saved
        comparisons and their images are kept in this browser. Delete them in
        Analyses before leaving a shared device. Do not include personal
        information. Export your work or reset it in Settings.
      </p>
      <a className="quietlink" href="/status">
        Data sources and service status →
      </a>
    </Public>
  );
}
