import { json, signInRequired, validPost, verifiedMember } from "../../../lib/account";
import { readSettings, saveSettings } from "../../../lib/settings/store";
import { change } from "../../../lib/settings/schema";

export async function GET() {
  const member = await verifiedMember();
  if (!member) return signInRequired();
  try { return json(await readSettings(member.id)); }
  catch { return json({ error: "Settings unavailable." }, 503); }
}

export async function PATCH(req: Request) {
  if (!validPost(req)) return json({ error: "Invalid request." }, 400);
  const member = await verifiedMember();
  if (!member) return signInRequired();
  const text = await req.text();
  if (text.length > 16384) return json({ error: "Request too large." }, 413);
  let payload: unknown;
  try { payload = JSON.parse(text); }
  catch { return json({ error: "Invalid JSON." }, 400); }
  const input = change.safeParse(payload);
  if (!input.success) return json({ error: "Check your settings." }, 400);
  try {
    const revision = await saveSettings(member.id, input.data);
    return revision ? json({ revision }) : json({ error: "Settings changed in another session." }, 409);
  } catch { return json({ error: "Could not save settings." }, 503); }
}
