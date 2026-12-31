import { revokePasskey, keyCookie } from "../../../../lib/passkeys";
import { cookies } from "next/headers";
import { recordEvent } from "../../../../lib/settings/store";
import { errors } from "jose";
import {
  origin,
  json,
  validPost,
  limited,
  safePath,
} from "../../../../lib/account";
import {
  firebaseCookie,
  firebaseConfig,
  validateFirebaseToken,
  startFirebaseSession,
  revokeFirebaseSession,
} from "../../../../lib/firebase-server";

export async function POST(req: Request) {
  if (
    !validPost(req) ||
    Number(req.headers.get("content-length")) > 12000 ||
    !req.headers.get("origin")
  )
    return json({ error: "Invalid request." }, 400);
  if (!firebaseConfig())
    return json({ error: "Firebase is not connected." }, 503);
  if (
    limited(
      "firebase:" +
        String(req.headers.get("x-forwarded-for")?.split(",")[0] || "local"),
      15,
    )
  )
    return json({ error: "Please wait one minute before trying again." }, 429);
  const body = await req.json().catch(() => null);
  if (typeof body?.token !== "string")
    return json({ error: "Sign in again." }, 400);
  const denied = () =>
    json(
      {
        error:
          "This session could not be verified. Sign in again with a verified email.",
      },
      401,
    );
  try {
    const member = await validateFirebaseToken(body.token);
    if (!member) return denied();
    const jar = await cookies();
    if (jar.has(keyCookie)) {
      await revokePasskey(jar.get(keyCookie)?.value);
      jar.delete(keyCookie);
    }
    await revokeFirebaseSession(jar.get(firebaseCookie)?.value);
    const value = await startFirebaseSession(member, body.token);
    for (const c of jar.getAll())
      if (/^sb-.*-auth-token(\.\d+)?$/.test(c.name)) jar.delete(c.name);
    jar.set(firebaseCookie, value, {
      httpOnly: true,
      secure: origin.startsWith("https:"),
      path: "/",
      sameSite: "lax",
      expires: new Date(member.expires * 1000),
    });
    await recordEvent(member.id, "login");
    return json({ redirect: safePath(body.next) });
  } catch (error) {
    if (
      error instanceof errors.JOSEError &&
      !(error instanceof errors.JWKSTimeout)
    )
      return denied();
    return json(
      {
        error:
          "Firebase verification is temporarily unavailable. Try again shortly.",
      },
      503,
    );
  }
}
