/**
 * Vercel-compatible database layer using Supabase PostgreSQL.
 * Replaces the synchronous node:sqlite DatabaseSync calls used locally.
 *
 * All functions are async and return Promise-based results.
 */

import { createClient } from "@supabase/supabase-js";

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co";
const supabaseServiceKey =
  process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
export const hasAdminDb = !!(process.env.NEXT_PUBLIC_SUPABASE_URL && supabaseServiceKey);

/** Admin client with service role key (bypasses RLS for server operations). */
export const supabase = createClient(
  supabaseUrl ?? "",
  supabaseServiceKey || "placeholder-service-key",
  { auth: { persistSession: false } },
);

/** Public client (respects RLS, used for user-scoped operations). */
export function supabasePublic(accessToken: string) {
  return createClient(supabaseUrl ?? "", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "", {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}

/** Helper to run a Supabase query and throw on error. */
export async function sb<T>(
  promise: PromiseLike<{ data: T | null; error: any }>,
): Promise<T> {
  const { data, error } = await promise;
  if (error) throw error;
  if (data === null) throw new Error("No data returned");
  return data;
}

/** Helper to run a Supabase query that may return null. */
export async function sbOpt<T>(
  promise: PromiseLike<{ data: T | null; error: any }>,
): Promise<T | null> {
  const { data, error } = await promise;
  if (error) throw error;
  return data;
}
