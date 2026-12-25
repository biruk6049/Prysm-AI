import { firebaseConfig } from "../../../lib/firebase-server";
import { notFound } from "next/navigation";
import { readFileSync } from "node:fs";
import { Public } from "../../../components/public";
import { CopyValue } from "../../../components/copy-value";
import { google, origin, url } from "../../../lib/account";
import { ArrowUpRight, RefreshCw } from "lucide-react";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Firebase setup · Prysm",
  robots: { index: false, follow: false },
};
function Link({ to, children }: { to: string; children: string }) {
  return (
    <a className="quietlink row" href={to} rel="noreferrer" target="_blank">
      {children}
      <ArrowUpRight size={16} />
    </a>
  );
}
export default async function Page() {
  if (!process.env.PRYSM_SOURCE_ARCHIVE) notFound();
  const project = url ? new URL(url).hostname.split(".")[0] : "",
    host = new URL(origin).origin;
  const dashboard =
    "https://supabase.com/dashboard/project/" + project + "/auth/";
  const enabled = await google(),
    firebase = firebaseConfig();
  return (
    <Public title="Set up Firebase sign-in">
      <div className="setupStatus row between">
        <span>
          Firebase ·{" "}
          {firebase
            ? "Configured for " + firebase.projectId
            : "Project connection required"}
        </span>
        <a className="row" href="/setup/auth">
          <RefreshCw size={15} />
          Recheck
        </a>
      </div>
      <p>
        Use Firebase for Google and email sign-in. The Spark plan covers these
        methods within its free limits. Existing passkey workspaces stay
        separate. Return with your saved passkey to keep using yours.
      </p>
      <section className="authStep">
        <small>01 / PROJECT</small>
        <h2>Create or select Prysm</h2>
        <p>
          In Firebase Console, select your Prysm project or choose Create a
          project. Name it Prysm and stay on Spark. Google Analytics is
          optional.
        </p>
        <Link to="https://console.firebase.google.com/">
          Open Firebase Console
        </Link>
      </section>
      <section className="authStep">
        <small>02 / SIGN-IN METHODS</small>
        <h2>Enable Google and email</h2>
        <p>
          Open Build → Authentication → Get started → Sign-in method. Enable
          Google, choose the support email and save. Then enable Email/Password
          and save. Firebase manages the Google client for this flow.
        </p>
        <Link to="https://console.firebase.google.com/project/_/authentication/providers">
          Open sign-in methods
        </Link>
      </section>
      <section className="authStep">
        <small>03 / AUTHORIZED DOMAIN</small>
        <h2>Allow this preview</h2>
        <p>
          In Authentication → Settings → Authorized domains, choose Add domain.
          Paste the hostname below without a protocol, port or path. Add your
          production hostname separately before launch.
        </p>
        <CopyValue label="Authorized domain" value={new URL(host).hostname} />
      </section>
      <section className="authStep">
        <small>04 / WEB APP</small>
        <h2>Find the three public settings</h2>
        <p>
          In Project settings → General → Your apps, select your web app. If you
          need one, choose Add app → Web, name it Prysm Web and register it.
          Leave Hosting unchecked. Choose SDK setup and configuration → Config.
        </p>
        <p>
          For assisted setup, copy only projectId, appId and apiKey from the
          Firebase web configuration. Keep service account files, OAuth secrets
          and OpenAI keys private.
        </p>
        <details>
          <summary>Server settings for manual setup</summary>
          <p>
            Replace each placeholder with its matching value, save the server
            environment and restart Prysm.
          </p>
          <CopyValue
            label="Environment template"
            value={
              "FIREBASE_PROJECT_ID=projectId\nFIREBASE_APP_ID=appId\nFIREBASE_WEB_API_KEY=apiKey"
            }
          />
        </details>
      </section>
      <section className="authStep">
        <small>05 / VERIFICATION</small>
        <h2>Test a new account</h2>
        <p>
          Once configured, open signup in a full browser tab. Accept the terms
          and choose Google. Confirm that the account appears under
          Authentication → Users. Sign out and sign in again with the same
          account to check that your workspace returns.
        </p>
        <p>
          For email signup, open the verification link in your inbox and return
          to Prysm to check your status. This flow uses a link instead of a
          numeric code.
        </p>
      </section>
      {url && (
        <details className="authStep legacySetup">
          <summary>
            Original Supabase configuration · Google{" "}
            {enabled ? "enabled" : "unavailable"}
          </summary>
          <section className="authStep">
            <small>01 / RETURN TO PRYSM</small>
            <h2>Allow the email and Google callback</h2>
            <p>
              In Supabase, set the Site URL to the current app origin and add
              the callback below to Redirect URLs. Save both settings. Use your
              public domain when you launch. This preview only works for its
              owner.
            </p>
            <CopyValue label="App origin" value={host} />
            <CopyValue
              label="Allowed redirect URL"
              value={host + "/auth/callback**"}
            />
            <Link to={dashboard + "url-configuration"}>
              Open Supabase URL settings
            </Link>
          </section>
          <section className="authStep">
            <small>02 / GOOGLE OAUTH</small>
            <h2>Create a web client</h2>
            <p>
              Select or create the Prysm project in Google Auth Platform. Set up
              the app name, support email and audience. If the app is in
              testing, add the Google accounts that will test it. Use only basic
              identity, email and profile access.
            </p>
            <p>
              Create a client of type Web application. Paste these two values
              into their respective fields.
            </p>
            <CopyValue label="Authorized JavaScript origin" value={host} />
            <CopyValue
              label="Authorized redirect URI"
              value={url + "/auth/v1/callback"}
            />
            <Link to="https://console.cloud.google.com/auth/clients/create">
              Create Google OAuth client
            </Link>
            <p>
              In Supabase, enable Google, enter the client ID and client secret
              from Google, and save. Leave nonce verification on. Return here
              and choose Recheck, then test Continue with Google on the sign-in
              page.
            </p>
            <Link to={dashboard + "providers?provider=Google"}>
              Open Google in Supabase
            </Link>
          </section>
          <section className="authStep">
            <small>03 / EMAIL DELIVERY</small>
            <h2>Send links and one-time codes</h2>
            <p>
              Keep Confirm email enabled. Supabase’s default sender only reaches
              team addresses and has a low hourly limit. For public delivery,
              connect a verified SMTP sender in Supabase and turn off email
              click tracking.
            </p>
            <Link to={dashboard + "smtp"}>Open SMTP settings</Link>
            <p>
              Once custom delivery is enabled, copy each template into the
              matching email body in Supabase. Each email contains a single-use
              code and a link. Using either one invalidates the other.
            </p>
            {(
              [
                ["confirmation", "Confirm sign up"],
                ["magic-link", "Magic link or OTP"],
                ["recovery", "Reset password"],
              ] as const
            ).map(([file, label]) => (
              <details key={file}>
                <summary>{label}</summary>
                <CopyValue
                  template
                  label={label + " HTML"}
                  value={readFileSync(
                    "supabase/templates/" + file + ".html",
                    "utf8",
                  )}
                />
              </details>
            ))}
            <Link to={dashboard + "templates"}>Open email templates</Link>
          </section>
        </details>
      )}
      <div className="row setupActions">
        <a className="primary" href="/login">
          Test sign-in
        </a>
        <a className="secondary" href="/signup">
          Test signup
        </a>
      </div>
    </Public>
  );
}
