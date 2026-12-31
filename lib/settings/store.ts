import { hasAdminDb, supabase } from "../db";
import { defaults, preferences, type Settings } from "./schema";

export async function readSettings(owner: string): Promise<Settings> {
  const { data, error } = await supabase.from("user_settings")
    .select("preferences,revision").eq("owner", owner).maybeSingle();
  if (error) throw error;
  return { revision: data?.revision ?? 0, preferences: preferences.parse({ ...defaults, ...data?.preferences }) };
}

export async function saveSettings(owner: string, { revision, preferences }: Settings) {
  const table = supabase.from("user_settings");
  const values = { preferences, revision: revision + 1, updated_at: new Date().toISOString() };
  const { data, error } = await (revision === 0
    ? table.insert({ ...values, owner })
    : table.update(values).eq("owner", owner).eq("revision", revision))
    .select("revision").maybeSingle();
  if (error?.code === "23505") return null;
  if (error) throw error;
  return data?.revision as number | undefined;
}

type Action = "login" | "password_change" | "plan_change" | "export" | "deletion_requested" |
  "deletion_cancelled" | "mfa_enabled" | "mfa_disabled" | "sessions_revoked";
export async function audit(owner: string, action: Action) {
  const { error } = await supabase.from("audit_log").insert({ owner, action });
  if (error) throw error;
}

// A logging outage must not prevent sign-in or change payment outcomes.
export async function recordEvent(owner: string, action: Action) {
  if (hasAdminDb) await audit(owner, action).catch(() => console.error("Audit unavailable:", action));
}
