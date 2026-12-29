import { createHash } from "node:crypto";
import {
  json,
  verifiedMember,
  signInRequired,
  validPost,
} from "../../../lib/account";
import { verifyBadge, badgeCode } from "../../../lib/verification";

export async function POST(req: Request) {
  const user = await verifiedMember();
  if (!user) return signInRequired();
  if (!validPost(req)) return json({ error: "Invalid request." }, 400);

  const secret = process.env.PRYSM_VERIFICATION_SECRET || process.env.prysm_verification_secret;
  if (!secret)
    return json(
      { error: "Verification is not configured on this server." },
      503,
    );

  const b = await req.json().catch(() => null);
  const { badge, content, source, timestamp } = b || {};

  if (
    typeof badge !== "string" ||
    typeof content !== "string" ||
    typeof source !== "string" ||
    typeof timestamp !== "string"
  )
    return json({ error: "Missing badge verification fields." }, 400);

  const valid = verifyBadge(badge, content, source, timestamp, secret);
  return json({
    valid,
    badge,
    code: badgeCode(
      createHash("sha256").update(`${content}|${source}|${timestamp}`).digest("hex"),
    ),
  });
}
