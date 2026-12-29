import { recent } from "../../../lib/records";
import { hasAdminDb } from "../../../lib/db";
export const dynamic = "force-dynamic";
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  if (hasAdminDb) {
    try {
      return Response.json(await recent(), { headers });
    } catch {
      console.error("Snapshot archive unavailable");
    }
  }
  return Response.json({ rows: [], count: 0, symbols: 0, first: null }, { headers, status: 503 });
}
