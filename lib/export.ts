import { createHash } from "node:crypto";
import type { Feed } from "./quotes";

/** Convert a market feed to CSV text for download. */
export function feedToCsv(feed: Feed): string {
  const lines: string[] = [
    "symbol,price,change,volume,time,provider,status",
  ];
  for (const [s, q] of Object.entries(feed.quotes)) {
    lines.push([
      s,
      q.price,
      q.change,
      q.volume ?? "",
      q.time,
      q.provider,
      q.status,
    ].join(","));
  }
  return lines.join("\n");
}

/** Convert usage counters to CSV text. */
export function usageToCsv(
  rows: Array<{ day: string; owner: string; kind: string; n: number }>,
): string {
  const lines: string[] = ["day,owner,kind,n"];
  for (const r of rows) {
    lines.push([r.day, r.owner, r.kind, r.n].join(","));
  }
  return lines.join("\n");
}

/** SHA-256 digest of a payload, for integrity verification of exports. */
export function digest(payload: string): string {
  return createHash("sha256").update(payload).digest("hex");
}
