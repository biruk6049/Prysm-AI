import { z } from "../validation";
import { currencies } from "./pairs";

export const dayMs = 86400000;
export const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const snapshot = z.object({
  date: z.iso.date(),
  usd: z.record(z.string(), z.number()),
});

export async function dailyRates(date: string, signal?: AbortSignal) {
  const path = "/v1/currencies/usd.min.json";
  for (const host of [
    `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${date}`,
    `https://${date}.currency-api.pages.dev`,
  ]) {
    if (signal?.aborted) break;
    try {
      const timeout = AbortSignal.timeout(4500);
      const res = await fetch(new URL(host + path), {
        redirect: "error", signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        ...(date === "latest" ? { cache: "no-store" as const } : { next: { revalidate: 2592000 } }),
      });
      if (!res.ok) continue;
      const data = snapshot.parse(await res.json());
      if (date !== "latest" && data.date !== date || data.date > isoDay(Date.now())) continue;
      const values: Record<string, number> = {};
      for (const code of Object.keys(currencies)) {
        const value = data.usd[code.toLowerCase()];
        if (!(value > 0) || !Number.isFinite(value)) throw Error("Missing conversion");
        values[code] = value;
      }
      if (values.USD === 1) return { date: data.date, values };
    } catch { /* The publisher provides a second CDN for outages. */ }
  }
  throw Error("Daily rates unavailable");
}
