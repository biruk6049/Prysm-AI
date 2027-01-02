import { json, limited, signInRequired, verifiedMember } from "../../../lib/account";
import { readyList } from "../../../lib/directory";
import { stocks } from "../../../lib/day-trader/setup";
import { scanStocks, study } from "../../../lib/day-trader/provider";
import { disclosures, research } from "../../../lib/day-trader/research";
import { publicRecords } from "../../../lib/day-trader/records";
import { z } from "../../../lib/validation";

const query = z.object({
  mode: z.enum(["scan", "study", "research", "house", "records"]).default("scan"),
  symbols: z.string().max(260).default(stocks.join(",")),
  member: z.string().trim().max(60).default(""),
  stop: z.enum(["mid", "low"]).default("mid"),
  reward: z.coerce.number().min(1).max(5).multipleOf(.5).default(2),
  date: z.iso.date().optional(), until: z.enum(["flat", "close"]).default("flat"),
});
export async function GET(request: Request) {
  const user = await verifiedMember();
  if (!user) return signInRequired();
  if (limited("desk:" + user.id, 35)) return json({ error: "Too many requests. Try again in a minute." }, 429);
  const parsed = query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return json({ error: "Check your session and plan settings." }, 400);
  const { mode, symbols, member, stop, reward, date, until } = parsed.data;
  try {
    if (mode === "house") return json(await disclosures(member));
    const list = await readyList();
    const selected = [...new Set(symbols.split(","))];
    if (selected.length > (mode === "scan" ? 12 : 1) || selected.some(s => list.get(s)?.class !== "stock"))
      return json({ error: "Choose up to 12 listed US stocks." }, 400);
    if (mode === "records") return json(await publicRecords(selected[0], list.get(selected[0])!.name));
    if (mode === "research") return json(await research(selected[0]));
    const rule = { stop, reward };
    if (mode === "study") return json(await study(selected[0], rule, date, until === "close"));
    return json(await scanStocks(selected, rule));
  } catch {
    return json({ error: "Source unavailable for this selection. Try again later." }, 503);
  }
}
