# Prysm · Market education workspace

Prysm is a Next.js app for exploring market data, reading charts and keeping research notes. New accounts can use a passkey without an email provider. Google sign-in supports a direct Google web client or Firebase. Email sign-in uses Supabase or Firebase. Original Supabase accounts stay separate.

## Run with passkeys

Use Node.js 24, npm and a writable project directory. Copy .env.example to .env.local if it does not already exist. The default origin is http://localhost:3000.

```sh
npm ci
npm run build
npm run start
```

Open [signup](http://localhost:3000/signup) in a full browser tab. Choose **Create with a passkey**, enter a display name, accept the terms and follow your device’s prompt. Finish onboarding and open your dashboard. Return to [sign-in](http://localhost:3000/login) with that saved passkey.

- Set PRYSM_ORIGIN to the exact trusted HTTPS origin before deploying. The local exception is http://localhost with its port. Each hostname has a separate passkey scope. Users need to enroll again on a different hostname.
- Use a persistent SQLite database on a single server. Protect PRYSM_DB and backups. Each passkey creates its own account. Reusing a name does not link two accounts. There is no email recovery for a lost passkey. Use a trusted, synced passkey manager.
- Verification requires a device PIN, biometric check or equivalent. The browser sends a public credential and signed assertions. One-time challenges expire after three minutes. Sessions expire after 24 hours and are revoked on sign-out.
- Each passkey opens a separate workspace. With checkout enabled, enter an email address for the Chapa receipt. The plan remains attached to the verified passkey account. This address cannot restore access, link accounts or transfer subscriptions.
- Keep configuration files, local databases, private keys and model weights out of source control. The /api/source archive route is only for the private owner preview. Leave PRYSM_SOURCE_ARCHIVE unset in deployments.

## Set up Firebase Authentication

1. Open the [Firebase Console](https://console.firebase.google.com/). Choose or create a Prysm project on the Spark plan. Analytics is optional.
2. Open Authentication → Sign-in method. Enable Google, choose a support address and save. Enable Email/Password as well.
3. Add the hostname from PRYSM_ORIGIN under Authentication → Settings → Authorized domains. Omit the protocol, port and path. Use localhost for local testing.
4. In Project settings → General → Your apps, register or select a web app. Under SDK setup and configuration → Config, copy projectId, appId and apiKey into FIREBASE_PROJECT_ID, FIREBASE_APP_ID and FIREBASE_WEB_API_KEY respectively. These public settings are separate from private OpenAI credentials. Keep the same Firebase project for returning users.
5. Restart Prysm and test signup, sign-out and sign-in. Verify a new user in Authentication → Users. For email confirmation, use the inbox link.

Firebase takes precedence over direct Google sign-in. Passkeys remain available. Each provider keeps its own workspace and subscription.

### Alternative automated Firebase setup

Install Node.js 24 and npm. Extract the ZIP and open a terminal in the Prysm folder. Run the setup from your own computer so the official Firebase CLI can open Google in your browser.

```sh
npm run setup:firebase
```

1. Choose your Google account if prompted. Check the email and project name shown in your terminal before confirming. Google may show this email as Prysm’s support contact. The setup uses the free Firebase plan and never links a billing account. It only deploys authentication settings.
2. The command uses the official Firebase CLI to create a new project and register a web app, then enables Google and Email/Password. It stores the project ID in .prysm-firebase-id. Keep that file and rerun from the same folder if setup stops. If Google requires acceptance of Firebase terms, review them in the [Firebase console](https://console.firebase.google.com/) before retrying. Do not proceed with a paid upgrade.
3. In Firebase Console → Authentication → Settings → Authorized domains, check the hostnames printed by the command. For local use add localhost. For the private cloud preview add only the exact preview hostname shown. Leave off the scheme, port and path. Remove any preview hostname you stop using. Run `npm run setup:firebase -- --check` to recheck the domain list. The domain check does not send an email or sign in a user.
4. Setup creates .env.local and a separate prysm-firebase-web.json with only four public Firebase client fields. Only that JSON is needed to connect the private preview separately. Keep .env.local, account credentials, sign-in codes, CLI logs and service account files private. Your CLI stays signed in on this computer until you run `npx -y firebase-tools@latest logout`.
5. To start the local app, run the following commands and open [Prysm](http://localhost:3000/login) in a full browser window.

```sh
npm ci
npm run dev
```

Use a writable working directory. Screenshot text recognition also requires Tesseract 5 with English language data on PATH. Use PRYSM_ORIGIN for the exact app origin without a trailing slash. Keep any model API key server-side. The ZIP excludes local credentials, databases, model weights, private content, node_modules and generated build assets.

### Manual Firebase setup and testing

If you already have a Firebase project, skip the creation command. Copy .env.example to .env.local and follow these steps. Firebase can run by itself. To retain original Supabase accounts, also set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY for the original Supabase project. These accounts can use /login?provider=supabase.

1. In a Firebase project, register a Web app. In Authentication, enable Email/Password and Google and set a support address. Under Authentication → Settings → Authorized domains, add the exact host of PRYSM_ORIGIN without scheme, path or port. Use a separate trusted production domain before launch.
2. Set FIREBASE_PROJECT_ID, FIREBASE_WEB_API_KEY and FIREBASE_APP_ID from the public Web SDK configuration in the server environment. The default Firebase auth domain is derived from projectId. Restart the app. Client secrets and service account keys are unnecessary. Restrict the key to the Firebase APIs needed by the browser and server. The server calls Identity Toolkit accounts:lookup, so a browser-only referrer restriction will block verification.
3. In a full browser tab test /signup with a controlled email, verify in the inbox, return to the original tab and check verification. The check does not request another email. Test Google, reset and sign-out independently. The setup page reports configuration presence, not successful authentication.
4. The Firebase browser SDK uses in-memory persistence. The server validates a fresh Google-signed ID token against the configured project, provider and confirmed email, then checks account status with Firebase. The browser receives an opaque HTTP-only session cookie that expires within one hour. Sign out to invalidate it immediately. Provider-side changes after sign-in take effect at the next sign-in or expiry. Store PRYSM_DB securely and persist it across restarts. It contains session digests, account email and name, and revisioned Firebase workspaces. Two accounts with identical email addresses on different providers remain separate. No automatic migration or subscription transfer is performed.

### Alternative for existing direct Google deployments

1. Set up branding and audience in [Google Auth Platform](https://console.cloud.google.com/auth/clients). Create a Web application OAuth client. Add the exact PRYSM_ORIGIN under Authorized JavaScript origins. Use a domain you control in production. Add authorized test users if required.
2. Set GOOGLE_CLIENT_ID in the server environment to the public web client ID ending in .apps.googleusercontent.com and restart. No Google client secret is required for this option. Leave the Firebase settings blank. A complete Firebase configuration takes precedence.
3. Check both /signup and /login in a full browser tab. Google Identity Services sends a signed ID token. The server checks the signature, issuer, audience, age, expiration, one-time challenge and verified email. The session expires within an hour and sign-out revokes it. The workspace is identified by Google client and subject. Keep using the same provider and client to retain access.

### Supabase

Apply supabase/migrations/001_workspaces.sql once for a new project. The private Prysm preview already has this migration. Enable email authentication and keep Confirm email on. Use /setup/auth on the private preview for copyable settings and HTML templates. This helper is disabled on public installations together with /api/source.

1. Open Supabase Authentication → URL Configuration. Set Site URL to your exact PRYSM_ORIGIN. Add PRYSM_ORIGIN followed by /auth/callback** to Redirect URLs to cover the callback and its query parameters. Use the exact trusted host. Remove preview and local entries before public launch.
2. In Google Auth Platform, set the app branding, audience and basic identity scopes. Add test users if needed. Create a Web application client. The authorized JavaScript origin is PRYSM_ORIGIN. The Google authorized redirect URI is NEXT_PUBLIC_SUPABASE_URL followed by /auth/v1/callback. A typical URI looks like https://PROJECT_REF.supabase.co/auth/v1/callback.
3. Enable Google in Supabase Authentication → Providers. Save the Google web client ID and secret there. Never put them in NEXT_PUBLIC variables or share them in chat. Leave nonce checks on. Refresh /login. The Google button appears when the Supabase public provider settings report Google enabled. Test the entire consent and redirect flow with an authorized account. An enabled flag alone does not verify credentials.
4. Supabase’s default sender is for project team members and has low rate limits. Configure a verified SMTP sender directly in Supabase for external users. Turn off link tracking. New Free projects require custom email delivery before editing templates. Copy supabase/templates/confirmation.html to Confirm sign up, magic-link.html to Magic link or OTP and recovery.html to Reset password. Each includes {{ .Token }} and {{ .ConfirmationURL }}. Without custom templates the default email may only contain a link.
5. Sign in via Email link or Password. Request a fresh email if an earlier one expired or opened on another device. Use the newest message once, either by opening the link in the requesting browser or by entering the numeric code. A repeat signup with a masked response requests passwordless sign-in and leaves the original password intact. Password recovery is separate. Test sign-up, email delivery, Google, recovery and logout with inboxes you control.

Provider references are [Supabase Google OAuth](https://supabase.com/docs/guides/auth/social-login/auth-google), [email templates](https://supabase.com/docs/guides/auth/auth-email-templates) and [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp).

Supabase sessions use server-managed HTTP-only cookies, marked Secure on HTTPS. Supabase members need a confirmed email. Supabase verifies the identity for protected server requests. The server stores daily usage counts in SQLite against the verified account ID. The private workspace holds onboarding answers, notes, watchlists, bookmarks and up to 30 saved question-and-answer pairs. A revision check protects against overwrites from another session. Export a backup from Settings before resetting data.

### AI

Prysm AI accepts a question without a symbol. Broad questions scan the 30 built-in instruments (7 crypto, 9 US stocks, 12 forex pairs and 2 metals). Name a market group or compare individual tickers, including available symbols from the extended directory. Each scan uses one message. The app checks quote freshness, trading hours, scheduled news and completed candles before displaying directional outlooks. Scans are timestamped snapshots. Single-symbol questions use the detailed signal and ledger workflow.

Set a server-side provider key and restart the app. Selection order is NVIDIA_API_KEY, OPENAI_API_KEY (Responses API with storage disabled), then ANTHROPIC_API_KEY. Optional model settings are NVIDIA_MODEL, OPENAI_MODEL and ANTHROPIC_MODEL. The question, recent chat history and relevant market records go to the configured provider. API charges can apply. Provider failures never switch to another hosted service.

If no provider is available or the response fails validation, multi-symbol text scans show a labelled technical screen using the 20-day moving average and 14-day RSI. Single-symbol AI verdicts require a configured provider.

The Analyst is for education only. Check figures and interpretations independently. Submitted screenshots (up to 3 MB each) go to the configured NVIDIA vision model alongside relevant market data. Remove personal information before submitting. Explicitly saved comparisons and images stay in browser IndexedDB, scoped by workspace, and can be deleted individually in Saved charts.

### Day Trader

Open `/app/day-trader` with a verified account. The [MIT-licensed Day Trader skill](https://github.com/Jakeschincariol/day-trader-skill) is adapted in TypeScript ([notice](licenses/day-trader-skill.txt)). No Claude installation, Python runtime, Quiver subscription or brokerage connection is required.

- Scan the nine built-in US stocks or up to 12 watchlist stocks. Search individual stocks from the active directory. Yahoo Finance supplies an unofficial, potentially delayed 60-day window of five-minute bars. Only completed regular-session bars count. The scanner refreshes while visible during market hours.
- The first close above the initial 15-minute high sets a long-only example. Choose the range midpoint or low as stop and a reward multiple. Entries end 30 minutes before the close. The planned exit is five minutes before the close. Price reminders use Prysm’s ordinary quote checks and stay active until triggered or removed.
- Time Machine simulates 10,000 paths with seed 19, resampling five-minute changes within two bars of the same time from at least 20 earlier full sessions. It separately tests the rule on those sessions. Stops win same-bar ties. Outcomes exclude fees, slippage and execution gaps. Neither simulation nor prior performance guarantees a result.
- Paper tickets require confirmation, use whole shares and reserve risk and cash by session. Limits apply to the local browser journal, which is separate from the server signal ledger. Older sessions are historical practice. The journal never places orders.
- Public data uses FINRA daily short-sale volume files, USAspending contracts, LDA.gov lobbying reports and the House Clerk’s disclosure index. Company names are matched against recent results; coverage can miss subsidiaries. House reports link to original PDFs by member. News links come from Yahoo RSS. Optional SEC financials require a descriptive `SEC_USER_AGENT` with a real contact email on the server. No paid data key is used. Check source terms and permitted display rights for your deployment.
- Ask Prysm AI about one stock’s short volume, lobbying or federal contracts to include dated public figures. The existing AI provider and usage rules still apply.

### Start

```sh
npm run build
npm start
```

Visit http://localhost:3000. For development use npm run dev. The source download route is disabled by default on new installations. Do not enable it on a public deployment.

## Data and trust

The directory refreshes on the first request and daily while the server runs. Active Coinbase USD products and Nasdaq screener stocks are kept in the SQLite assets table. The initial 16 symbols appear while a new server loads listings. Class shares use dots. For backwards compatibility the original crypto instruments retain short internal IDs, with a provider symbol such as BTC-USD. Other coins use the full USD pair. Colliding US stock names use a .US suffix. The browser mounts only the current results page and fetches those prices. Volume, price and change sorting and mover filters are local to that page.

A shared Coinbase WebSocket tracks visible symbols. Server-sent events sample new crypto prices once per second. The single-process hub uses memory for current prices and cached history. Run one Node worker. Nasdaq stock snapshots refresh every 30 seconds and can be delayed. The preview does not require Redis or Alpaca. No feed guarantees a different quote on every update. The landing page waits for provider data. Failed requests show an unavailable state with a retry option. Crypto quotes use Coinbase Exchange, with a Kraken UTC-day fallback. US stock quotes use Nasdaq. The change interval, source and timestamp can differ between providers. The price chart uses Coinbase candles and Stock Analysis daily US stock history. Quote timestamps can be more recent than the end of the chart. Market data can be delayed or unavailable.

The dashboard and Analyst request current provider observations. A closed exchange can show its latest close. The Reasoning Ledger summarizes completed daily sessions. Previously saved bookmarks are preserved as dated snapshots. Legacy files are used to recover those saved entries only. The data scorecard counts hourly snapshots collected as people view the app.

The SQLite database prysm.sqlite stores public market records and usage counters. The archive records at most one snapshot per symbol per UTC hour. Database triggers reject edits and deletions. Verify Lock recomputes the SHA-256 digest of the exact saved record in the browser. This checks consistency with the saved fingerprint, not source accuracy or protection against a database administrator. Retain this database on persistent storage. Use PRYSM_DB to override its path.

## Access and limits

Visitors can view the landing page, public market chart, data status, documentation and public record scorecard. The full directory, personal workspace, analyst, usage and chart reader require a verified session. The server checks membership allowances for each AI question and chart upload. They reset at midnight UTC. The analyst handles one local generation at a time, with up to three waiting requests. Each answer identifies its source, time and recorded figures where available. Follow-ups use the most recent asset within the conversation.

## Memberships

Compare plans at /pricing and view usage, payment history and renewal options at /app/billing. Device verification or email verification grants Free access. The server grants paid access only on successful verification of a live payment.

| Plan | Questions per day | Chart uploads per day | Monthly | Yearly |
| --- | ---: | ---: | --- | --- |
| Free | 60 | 10 | Free | Free |
| Pro | 150 | 30 | USD 19 or ETB 1,900 | USD 180 or ETB 18,000 |
| Elite | 300 | 60 | USD 49 or ETB 4,900 | USD 470 or ETB 47,000 |

Prices are set independently in lib/billing.ts. Review the proposed ETB prices before enabling payment. PRYSMXMAS applies automatically to new paid members from 23 December 2026 through 6 January 2027 inclusive in Addis Ababa. The 30% discount covers the first annual term or up to three consecutive monthly terms on the same plan when renewed before expiry. Each payment buys one period. Memberships renew manually and revert to Free on expiry. Switching tiers is available after expiry.

### Hosted payments

The private preview has checkout disabled. For a live installation, the merchant must supply a publicly reachable HTTPS PRYSM_ORIGIN, server-only CHAPA_SECRET_KEY and CHAPA_WEBHOOK_SECRET, plus CHAPA_CURRENCIES containing only the enabled currencies (ETB, USD or both separated by a comma). Configure body-signed Chapa notifications for /api/webhooks/chapa on the public origin. Keep payment credentials out of client settings, archives and logs. The hosted payment page controls availability of CBE, Telebirr, other Ethiopian banks, Visa and Mastercard. The UI shows the method reported by Chapa, which may be a generic card label.

Each browser return, callback or signed notification triggers a server-side check of the payment reference, live mode, status, currency and exact amount. A redirect cannot activate a plan. A verified refund or reversal revokes the applicable term. A pending checkout link expires locally after one hour. Check the original transaction before paying again. Conflicting confirmations are marked for manual review. Reconcile these against the merchant records before resolving any discrepancy.

For Vercel, apply Supabase migrations through `004_billing.sql` before enabling the server-only `SUPABASE_SECRET_KEY` or `SUPABASE_SERVICE_ROLE_KEY`. Set `NEXT_PUBLIC_SUPABASE_URL` to the project API URL. Migration 004 removes client write access to membership and usage data. Review any existing verified records and resolve duplicate open reviews before migration. Without the database, Billing shows plan details and browser-local counts only. These counts do not enforce a server quota.

With billing storage connected, currencies without hosted checkout use the manual transfer instructions in `components/memberships.tsx`. Check the recipient details and QR code before enabling storage. Reconcile each `Review` receipt against the merchant account, amount and currency before an administrator sets `status` to `Verified` and sets `starts` and `ends` in Unix milliseconds. The hosted provider receives the receipt email, price, currency and merchant reference. Confirm that each enabled method and signed notification works before accepting subscriptions.

## Testing

Run node tests/openai.mjs for an offline OpenAI contract check. For passkey tests run a separate server using PRYSM_ORIGIN=http://localhost:3210 and an isolated PRYSM_DB, then run PRYSM_TEST_LIVE=1 python tests/passkeys.py with Chromium and Python Playwright. Passkey tests create real credentials on a virtual authenticator in the isolated database. Set PRYSM_TEST_LOCAL_AI=1 only with the local model installed.

Run node tests/google.mjs for direct Google authentication checks. Run node tests/firebase.mjs for offline Firebase token, verification, session and workspace isolation tests. Run node tests/memberships.mjs for isolated payment checks with network access disabled and an in-memory database. Run npm run build, npm run typecheck and npm run lint. With the production server running, run python tests/verified.py and python tests/account.py with Python Playwright and Chromium. PRYSM_URL defaults to http://localhost:3000. These checks never request email. After the app records at least one quote, run node tests/records.mjs for numerical, replay and snapshot checks. tests/isolation.sql checks row visibility in a rollback-only transaction.

## Hosting

The private Cloud preview is for the owner. A public installation needs an HTTPS origin, a persistent Node.js 24 host with SQLite, Tesseract, model weights or a configured AI provider, and the matching authentication settings for each enabled provider. Leave PRYSM_SOURCE_ARCHIVE unset on any public host. Confirm access to data feeds and email delivery to external recipients before inviting users.

The supplied brand guide informed the Prysm mark. Fonts use the SIL Open Font License. Symbol artwork comes from Simple Icons, cryptocurrency-icons and Trust Wallet assets. Names and logos belong to their respective owners. Qwen3 is distributed under Apache 2.0. The optional GGUF download uses Unsloth's quantization.
