// Accept the original Vercel variable names, but only bundle public values.
function projectUrl(value) {
  if (!value) return;
  const url = URL.parse(value.trim());
  if (!url || url.username || url.password || url.search || url.hash) return;
  if (url.protocol !== "https:" &&
      !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) return;
  if (["/", "/rest/v1", "/rest/v1/"].includes(url.pathname)) return url.origin;
}

function publicKey(value) {
  const key = value?.trim();
  if (!key) return;
  if (/^sb_publishable_[\w-]+$/.test(key)) return key;
  // Older projects use a JWT for the public anon key.
  if (/^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(key)) {
    try {
      const payload = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString());
      if (payload.role === "anon") return key;
    } catch {
      return;
    }
  }
}

const url = projectUrl(process.env.NEXT_PUBLIC_SUPABASE_URL) ||
  projectUrl(process.env.SUPABASE_URL) || projectUrl(process.env.supabase_url);
const key = publicKey(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ||
  publicKey(process.env.SUPABASE_PUBLISHABLE_KEY) ||
  publicKey(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) ||
  publicKey(process.env.SUPABASE_ANON_KEY) || publicKey(process.env.supabase_anon_key);
if (!url || !key) {
  console.warn("Supabase sign-in disabled: set NEXT_PUBLIC_SUPABASE_URL to the project API URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to the publishable key.");
}
process.env.NEXT_PUBLIC_SUPABASE_URL = url || "";
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = key || "";

export default {
  devIndicators: false,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), display-capture=(), usb=(), publickey-credentials-get=(self), publickey-credentials-create=(self)" },
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
        ],
      },
      {
        source: "/api/((?!openapi$).*)",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          { key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'" },
        ],
      },
      {
        source: "/auth/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
    ];
  },
  outputFileTracingRoot: new URL(".", import.meta.url).pathname,
  serverExternalPackages: ["undici"],
  async rewrites() {
    return [
      {
        source:
          "/app/:section(markets|analyst|day-trader|settings|watchlist|saved|notebook|ledger|help)",
        destination: "/app",
      },
      { source: "/app/markets/:symbol", destination: "/app" },
    ];
  },
};
