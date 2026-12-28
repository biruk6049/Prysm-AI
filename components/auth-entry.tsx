import { hasSupabase } from "../lib/account";
import { Auth } from "./auth";
import { firebaseConfig, googleWebClient } from "../lib/firebase-server";
export type Search = Promise<Record<string, string | string[] | undefined>>;
export async function AuthEntry({
  page,
  search,
}: {
  page: "signup" | "login" | "forgot";
  search: Search;
}) {
  const p = await search;
  const config = firebaseConfig();
  const legacy = hasSupabase && p.provider === "supabase" && !!config;
  return (
    <Auth
      signup={page === "signup"}
      initial={page === "forgot" ? "forgot" : undefined}
      firebase={legacy ? null : config}
      googleClient={legacy ? null : googleWebClient()}
      legacy={legacy}
      showOriginal={hasSupabase}
    />
  );
}
