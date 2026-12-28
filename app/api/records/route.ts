import { recent } from "../../../lib/records";
export const dynamic = "force-dynamic";
export function GET() {
  return Response.json(recent(), { headers: { "Cache-Control": "no-store" } });
}
