import {
  json,
  verifiedMember,
  signInRequired,
  validPost,
} from "../../../lib/account";
import { find } from "../../../lib/records";
import { buildReportMetadata } from "../../../lib/reports";

export async function POST(req: Request) {
  const user = await verifiedMember();
  if (!user) return signInRequired();
  if (!validPost(req)) return json({ error: "Invalid request." }, 400);

  const b = await req.json().catch(() => null);
  const { recordId } = b || {};
  if (typeof recordId !== "string")
    return json({ error: "Missing recordId." }, 400);

  const row = await find(recordId);
  if (!row) return json({ error: "Record not found." }, 404);

  const report = buildReportMetadata(row);
  return json({ report });
}
