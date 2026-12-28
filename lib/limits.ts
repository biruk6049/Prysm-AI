import { usage } from "./records";
import { access, tiers } from "./billing";
export function meter(
  kind: keyof typeof tiers.Free,
  use: boolean,
  owner: string,
) {
  const max = access(owner).limits[kind],
    count = usage(owner, kind, max, use);
  return { count: count < 0 ? max : count, max, blocked: count < 0 };
}
