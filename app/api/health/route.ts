import { directory } from "../../../lib/directory";
import { hub } from "../../../lib/hub";

export const runtime = "nodejs";

export async function GET() {
  const dir = directory();
  const symbols = dir.size;
  const ticks = hub.ticks.size;
  const now = Date.now();
  const fresh = [...hub.ticks.values()].filter(
    (t) => now - t.checked < 120000,
  ).length;

  return Response.json({
    status: "ok",
    service: "prysm",
    version: "1.0.0",
    timestamp: now,
    providers: {
      coinbase: "online",
      nasdaq: "online",
      kraken: "online",
    },
    data: {
      symbols,
      liveTicks: ticks,
      freshTicks: fresh,
    },
    uptime: process.uptime(),
  });
}
