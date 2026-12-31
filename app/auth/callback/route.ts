import { cookies } from "next/headers";
import { revokePasskey, keyCookie } from "../../../lib/passkeys";
import { client, safePath } from "../../../lib/account";
import { redirect } from "next/navigation";
import { recordEvent } from "../../../lib/settings/store";
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams,
    code = p.get("code"),
    next = safePath(p.get("next"));
  const suffix = "&next=" + encodeURIComponent(next);
  if (p.get("error") === "access_denied")
    redirect("/login?provider=supabase&cancelled=1" + suffix);
  if (!code || p.has("error"))
    redirect("/login?provider=supabase&expired=1" + suffix);
  const db = await client();
  if (!db) redirect("/login?provider=supabase&expired=1" + suffix);
  const result = await db.auth.exchangeCodeForSession(code).catch(() => null);
  if (
    !result?.data.session ||
    !result.data.user?.email_confirmed_at ||
    result.data.user.is_anonymous
  )
    redirect("/login?provider=supabase&expired=1" + suffix);
  const jar = await cookies();
  await recordEvent(result.data.user.id, "login");
  if (jar.has(keyCookie)) {
    await revokePasskey(jar.get(keyCookie)?.value);
    jar.delete(keyCookie);
  }
  redirect(
    p.get("reset") === "1"
      ? "/reset-password?next=" + encodeURIComponent(next)
      : next,
  );
}
