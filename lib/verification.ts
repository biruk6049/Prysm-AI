import { createHash, timingSafeEqual } from "node:crypto";

const BADGE_VERSION = "prysm-v1";

/**
 * Generate a cryptographic verification badge for a market record or AI answer.
 * The badge binds the content, source, timestamp, and a secret salt into a
 * SHA-256 hash that can be independently verified without revealing the salt.
 *
 * @param content   The canonical string being certified (e.g. JSON of a record)
 * @param source    Data provider name (Coinbase, Nasdaq, Kraken, Stock Analysis)
 * @param timestamp ISO timestamp of when the data was observed
 * @param secret    Server-side secret salt (PRYSM_VERIFICATION_SECRET)
 * @returns { badge, hash } — human-readable badge string and raw hex hash
 */
export function generateBadge(
  content: string,
  source: string,
  timestamp: string,
  secret: string,
): { badge: string; hash: string } {
  const payload = `${BADGE_VERSION}|${source}|${timestamp}|${createHash("sha256").update(content).digest("hex")}`;
  const hash = createHash("sha256")
    .update(`${payload}|${secret}`)
    .digest("hex");
  const badge = `${BADGE_VERSION}.${source}.${timestamp.slice(0, 10)}.${hash.slice(0, 16)}`;
  return { badge, hash };
}

/**
 * Verify a badge against its content, source, timestamp, and secret.
 * Returns true if the badge is valid and matches.
 */
export function verifyBadge(
  badge: string,
  content: string,
  source: string,
  timestamp: string,
  secret: string,
): boolean {
  try {
    const parts = badge.split(".");
    if (parts.length !== 4) return false;
    if (parts[0] !== BADGE_VERSION) return false;
    if (parts[1] !== source) return false;

    const { hash } = generateBadge(content, source, timestamp, secret);
    const expectedSuffix = hash.slice(0, 16);
    if (parts[3] !== expectedSuffix) return false;

    // Constant-time comparison to avoid timing leaks
    const a = Buffer.from(badge, "utf8");
    const b = Buffer.from(`${BADGE_VERSION}.${source}.${timestamp.slice(0, 10)}.${expectedSuffix}`, "utf8");
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/**
 * Generate a short verification code for display on UI (e.g. "PRYSM-ABCD1234").
 */
export function badgeCode(hash: string): string {
  return `PRYSM-${hash.slice(0, 8).toUpperCase()}`;
}
