import { firebaseConfig, googleWebClient } from "../../../lib/firebase-server";
import { notFound } from "next/navigation";
import { readFileSync } from "node:fs";
import { Public } from "../../../components/public";
import { CopyValue } from "../../../components/copy-value";
import { google, origin, url } from "../../../lib/account";
import { ArrowUpRight, RefreshCw } from "lucide-react";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Sign-in setup · Prysm",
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
  if (!process.env.PRYSM_SOURCE_ARCHIVE || !url) notFound();
  const project = new URL(url).hostname.split(".")[0],
    host = new URL(origin).origin;
  const dashboard =
    "https://supabase.com/dashboard/project/" + project + "/auth/";
  const enabled = await google(),
    firebase = firebaseConfig();
  return (
    <Public title="Set up sign-in">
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
      <section className="authStep">
        <small>
          GOOGLE SIGN-IN · {googleWebClient() ? "CONFIGURED" : "OPTIONAL"}
        </small>
        <h2>Connect Google directly</h2>
        <p>
          For Google signup and sign-in without Firebase, configure your brand
          and audience in Google Auth Platform. Create an OAuth client of type
          Web application and add this exact origin.
        </p>
        <CopyValue label="Authorized JavaScript origin" value={host} />
        <p>
          Set GOOGLE_CLIENT_ID on the server to the public client ID ending in
          .apps.googleusercontent.com and restart Prysm. No client secret is
          needed. Use a domain you control for launch.
        </p>
        <Link to="https://console.cloud.google.com/auth/clients">
          Open Google Auth Platform
        </Link>
      </section>
      <p>
        Alternatively, configure Firebase below for Google and email sign-in.
        Firebase takes precedence when connected. Accounts stay with their
        original provider. Use your existing passkey to return to a passkey
        workspace.
      </p>
      <section className="authStep">
        <small>01 / FIREBASE</small>
        <h2>Register Prysm as a web app</h2>
        <p>
          Choose a Firebase project and register a Web app in Project settings.
          In Authentication, enable Google with a support email and enable
          Email/Password. For this flow, Firebase manages the Google OAuth
          client.
        </p>
        <Link to="https://console.firebase.google.com/">
          Open Firebase Console
        </Link>
      </section>
      <section className="authStep">
        <small>02 / AUTHORIZED DOMAIN</small>
        <h2>Allow sign-in from this preview</h2>
        <p>
          Under Authentication → Settings → Authorized domains, add the hostname
          below. This private preview is only accessible to its owner. Add your
          public hostname separately when you launch.
        </p>
        <CopyValue label="Authorized domain" value={new URL(host).hostname} />
      </section>
      <section className="authStep">
        <small>03 / WEB CONFIGURATION</small>
        <h2>Connect the web app</h2>
        <p>
          Use the three matching values from your Firebase web app’s public SDK
          configuration in the Prysm server environment. Restart the server
          after saving. Keep service account files and private keys out of this
          configuration.
        </p>
        <CopyValue
          label="Server environment template"
          value={
            "FIREBASE_PROJECT_ID=projectId\nFIREBASE_APP_ID=appId\nFIREBASE_WEB_API_KEY=apiKey"
          }
        />
        <p>
          After connecting, try Google sign-in in a full browser tab. For email
          accounts, open Firebase’s verification link and return to Prysm to
          finish signing in.
        </p>
        <a href="/login" className="primary">
          Open sign-in
        </a>
      </section>
      <details className="authStep legacySetup">
        <summary>
          Original Supabase configuration · Google{" "}
          {enabled ? "enabled" : "unavailable"}
        </summary>
        <section className="authStep">
          <small>01 / RETURN TO PRYSM</small>
          <h2>Allow the email and Google callback</h2>
          <p>
            In Supabase, set the Site URL to the current app origin and add the
            callback below to Redirect URLs. Save both settings. Use your public
            domain when you launch. This preview only works for its owner.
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
            the app name, support email and audience. If the app is in testing,
            add the Google accounts that will test it. Use only basic identity,
            email and profile access.
          </p>
          <p>
            Create a client of type Web application. Paste these two values into
            their respective fields.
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
            from Google, and save. Leave nonce verification on. Return here and
            choose Recheck, then test Continue with Google on the sign-in page.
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
            connect a verified SMTP sender in Supabase and turn off email click
            tracking.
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
