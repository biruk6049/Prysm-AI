// Use the stable production domain for auth callbacks and passkey registration.
const vercelHost =
  (process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL) ||
  process.env.VERCEL_URL;
const configured = process.env.PRYSM_ORIGIN?.trim();

export const origin =
  vercelHost && !configured?.startsWith("https://")
    ? `https://${vercelHost}`
    : configured || "http://localhost:3000";
