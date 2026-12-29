import {
  json,
  verifiedMember,
  signInRequired,
  validPost,
} from "../../../lib/account";
import {
  dashboard,
  BillingError,
  resume,
  startCheckout,
  submitManualPayment,
  verifyPayment,
} from "../../../lib/billing";

export async function GET() {
  const user = await verifiedMember();
  if (!user) return signInRequired();
  return json(await dashboard(user.id));
}

export async function POST(req: Request) {
  if (!validPost(req)) return json({ error: "Invalid request." }, 400);
  const user = await verifiedMember();
  if (!user) return signInRequired();

  const b = await req.json().catch(() => null);
  try {
    if (b?.action === "manual") {
      const result = await submitManualPayment(user.id, b);
      return json({ ...result.dashboard, ref: result.ref });
    }
    if (b?.action === "checkout") {
      const email: string =
        user.email ||
        (user.id.startsWith("passkey:") && typeof b.receiptEmail === "string"
          ? b.receiptEmail.trim()
          : "");
      if (
        !email ||
        email.length > 254 ||
        !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) ||
        Array.from(email).some(
          (ch) => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127,
        )
      )
        return json(
          { error: "Enter a valid email address for your payment receipt." },
          400,
        );
      return json(await startCheckout(user.id, email, b));
    }
    if (typeof b?.ref === "string") {
      if (b.action === "resume") return json(await resume(user.id, b.ref));
      if (b.action === "verify") {
        await verifyPayment(b.ref, user.id);
        return json(await dashboard(user.id));
      }
    }
    return json({ error: "Unknown request." }, 400);
  } catch (e) {
    if (e instanceof BillingError) return json({ error: e.message }, 400);
    return json(
      {
        error:
          "Billing is temporarily unavailable. If you already paid, keep your receipt and contact support before paying again.",
      },
      503,
    );
  }
}
