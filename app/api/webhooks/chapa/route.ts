import {
  BillingError,
  signedEvent,
  verifyPayment,
} from "../../../../lib/billing";
import { limited } from "../../../../lib/account";
async function reconcile(ref: unknown) {
  if (typeof ref !== "string" || !/^PRY-[0-9A-F]{24}$/.test(ref))
    return new Response(null, { status: 400 });
  if (limited("notify:" + ref, 12)) return new Response(null, { status: 429 });
  try {
    await verifyPayment(ref);
    return Response.json({ received: true });
  } catch (e) {
    return new Response(null, {
      status: e instanceof BillingError ? 400 : 503,
    });
  }
}
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  return reconcile(p.get("ref") || p.get("trx_ref") || p.get("tx_ref"));
}
export async function POST(req: Request) {
  if (Number(req.headers.get("content-length")) > 65536)
    return new Response(null, { status: 413 });
  const raw = await req.text();
  if (
    !signedEvent(
      raw,
      req.headers.get("x-chapa-signature") ||
        req.headers.get("chapa-signature") ||
        "",
    )
  )
    return new Response(null, { status: 403 });
  try {
    const event = JSON.parse(raw);
    return reconcile(event.tx_ref || event.data?.tx_ref);
  } catch {
    return new Response(null, { status: 400 });
  }
}
