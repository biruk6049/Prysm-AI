import {
  json,
  verifiedMember,
  signInRequired,
  validPost,
  limited,
} from "../../../lib/account";
import {
  BillingError,
  dashboard,
  startCheckout,
  verifyPayment,
  resume,
} from "../../../lib/billing";
export async function GET() {
  const user = await verifiedMember();
  return user ? json(dashboard(user.id)) : signInRequired();
}
export async function POST(req: Request) {
  if (!validPost(req) || Number(req.headers.get("content-length")) > 2048)
    return json({ error: "Invalid request." }, 400);
  const user = await verifiedMember();
  if (!user || !user.email) return signInRequired();
  if (limited("payments:" + user.id, 20))
    return json({ error: "Please wait before checking again." }, 429);
  const b = await req.json().catch(() => null);
  try {
    if (b?.action === "checkout")
      return json(await startCheckout(user.id, user.email, b));
    if (typeof b?.ref === "string") {
      if (b.action === "resume") return json({ url: resume(user.id, b.ref) });
      if (b.action === "verify") {
        await verifyPayment(b.ref, user.id);
        return json(dashboard(user.id));
      }
    }
    return json({ error: "Unknown request." }, 400);
  } catch (e) {
    if (e instanceof BillingError) return json({ error: e.message }, 409);
    return json(
      {
        error:
          "Chapa could not be reached. Check payment history before trying again.",
      },
      503,
    );
  }
}
