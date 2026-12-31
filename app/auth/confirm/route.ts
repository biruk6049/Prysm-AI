import { cookies } from "next/headers";
import { revokePasskey, keyCookie } from "../../../lib/passkeys";
import { client, safePath } from "../../../lib/account";
import { redirect } from "next/navigation";
import { recordEvent } from "../../../lib/settings/store";
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams,
    token_hash = p.get("token_hash"),
    type = p.get("type"),
    next = safePath(p.get("next"));
  const expired =
    "/login?provider=supabase&expired=1&next=" + encodeURIComponent(next);
  if (
    !token_hash ||
    !(
      type === "signup" ||
      type === "email" ||
      type === "magiclink" ||
      type === "recovery"
    )
  )
    redirect(expired);
  const db = await client();
  if (!db) redirect(expired);
  const result = await db.auth
    .verifyOtp({ token_hash, type })
    .catch(() => null);
  if (
    !result?.data.session ||
    !result.data.user?.email_confirmed_at ||
    result.data.user.is_anonymous
  )
    redirect(expired);
  const jar = await cookies();
  await recordEvent(result.data.user.id, "login");
  if (jar.has(keyCookie)) {
    await revokePasskey(jar.get(keyCookie)?.value);
    jar.delete(keyCookie);
  }
  redirect(
    type === "recovery"
      ? "/reset-password?next=" + encodeURIComponent(next)
      : next,
  );
}
