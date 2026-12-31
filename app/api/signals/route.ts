import { z } from "zod";
import { json, signInRequired, validPost, verifiedMember } from "../../../lib/account";
import { supabase } from "../../../lib/db";
import { guard } from "../../../lib/signal/guard";
import { signals } from "../../../lib/signal/log";

export async function GET() {
  const member = await verifiedMember();
  if (!member) return signInRequired();
  try {
    const rows = await signals(member.id);
    const { data, error } = await supabase.from("paper_trades")
      .select("signal_hash,entry,units,opened_at").eq("owner", member.id)
      .order("opened_at", { ascending: false }).limit(100);
    if (error) throw error;
    return json({ rows, trades: data });
  } catch {
    return json({ error: "Signal history unavailable." }, 503);
  }
}

const trade = z.object({ hash: z.string().regex(/^[a-f0-9]{64}$/), units: z.number().positive().max(1e9) });
export async function POST(req: Request) {
  if (!validPost(req)) return json({ error: "Invalid request." }, 400);
  const member = await verifiedMember();
  if (!member) return signInRequired();
  const input = trade.safeParse(await req.json().catch(() => null));
  if (!input.success) return json({ error: "Check the number of units." }, 400);
  const { hash, units } = input.data;
  try {
    const [row] = await signals(member.id, hash);
    if (!row) return json({ error: "Signal unavailable." }, 404);
    const { signal } = guard(row.signal, Date.now(), row.reason);
    if (!signal.entry_zone || !["BUY", "SELL"].includes(signal.action))
      return json({ error: "Run a fresh analysis before recording a paper trade." }, 409);
    const entry = (signal.entry_zone.low + signal.entry_zone.high) / 2;
    const { error } = await supabase.from("paper_trades").insert({
      owner: member.id, signal_hash: hash, units, entry,
    });
    if (error?.code === "23505") return json({ error: "Already recorded for this signal." }, 409);
    if (error) throw error;
    return json({ entry, units });
  } catch {
    return json({ error: "Could not save paper trade." }, 503);
  }
}
