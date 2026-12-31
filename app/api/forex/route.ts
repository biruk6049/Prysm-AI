import { json, signInRequired, verifiedMember } from "../../../lib/account";
import { referenceRates } from "../../../lib/forex/provider";
import { strength } from "../../../lib/forex/tools";

export async function GET() {
  if (!(await verifiedMember())) return signInRequired();
  try {
    const data = await referenceRates();
    return json({ day: strength(data, 1), week: strength(data, 7) });
  } catch {
    return json({ error: "Reference data unavailable." }, 503);
  }
}
