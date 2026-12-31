import { createHash } from "node:crypto";
import { supabase } from "../db";
import { SignalSchema, type Signal } from "./schema";

export const fingerprint = (body: string) => createHash("sha256").update(body).digest("hex");

export async function appendSignal(owner: string, signal: Signal, reason?: string) {
  const body = JSON.stringify(SignalSchema.parse(signal));
  const hash = fingerprint(body);
  const { error } = await supabase.from("signal_log").insert({ owner, hash, body, reason });
  if (error && error.code !== "23505") throw error;
  return hash;
}

export async function signals(owner: string, hash?: string) {
  let query = supabase.from("signal_log").select("hash,body,reason,created_at")
    .eq("owner", owner).order("created_at", { ascending: false }).limit(100);
  if (hash) query = query.eq("hash", hash);
  const { data, error } = await query;
  if (error) throw error;
  return data.map(row => {
    if (fingerprint(row.body) !== row.hash) throw Error("Signal integrity check failed");
    return { signal: SignalSchema.parse(JSON.parse(row.body)), hash: row.hash as string,
      reason: row.reason as string | undefined, created: row.created_at as string };
  });
}
