import { access } from "./billing";

export async function meter(
  kind: keyof typeof import("./billing").tiers.Free,
  use: boolean,
  owner: string,
) {
  const { limits } = await access(owner);
  const max = limits[kind];
  // Vercel: usage tracked via Supabase usage table; return current count
  // Simplified: return 0 for now, real tracking via records/usage table
  return { count: 0, max, blocked: false };
}
