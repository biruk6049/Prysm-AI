import { randomBytes } from "node:crypto";

// Each HTML response gets its own nonce. Never reuse it across requests or
// accept it from a caller. Next.js reads the request CSP during rendering.
export function documentPolicy(development: boolean, firebaseProject?: string) {
  const nonce = randomBytes(24).toString("base64");
  const firebase = firebaseProject && /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(firebaseProject)
    ? ` https://${firebaseProject}.firebaseapp.com` : "";
  const google = "https://accounts.google.com";
  const recaptcha = "https://www.google.com/recaptcha/ https://www.recaptcha.net/recaptcha/";
  const csp = [
    "default-src 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""} ${google}/gsi/client https://apis.google.com ${recaptcha} https://www.gstatic.com/recaptcha/`,
    "script-src-attr 'none'",
    // Chart layout and the Google sign-in widget use inline styles.
    `style-src 'self' 'unsafe-inline' ${google}/gsi/style`,
    "font-src 'self'",
    "img-src 'self' data: blob: https://www.gstatic.com https://lh3.googleusercontent.com",
    "worker-src 'self'",
    "manifest-src 'self'",
    `frame-src 'self' ${google} ${recaptcha} https://recaptcha.google.com${firebase}`,
    `connect-src 'self' ${google} https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com ${recaptcha}${firebase}${development ? " ws: wss:" : ""}`,
  ].join("; ");
  return { nonce, csp };
}
