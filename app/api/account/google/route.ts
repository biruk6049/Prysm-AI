import { cookies } from "next/headers";
import { recordEvent } from "../../../../lib/settings/store";
import {
  origin,
  json,
  limited,
  validPost,
  safePath,
} from "../../../../lib/account";
import { keyCookie, revokePasskey } from "../../../../lib/passkeys";
import {
  firebaseCookie,
  googleWebClient,
  newGoogleChallenge,
  googleIdentity,
  revokeFirebaseSession,
  startFirebaseSession,
} from "../../../../lib/firebase-server";

export async function POST(req: Request) {
  if (
    !validPost(req) ||
    req.headers.get("origin") !== new URL(origin).origin ||
    Number(req.headers.get("content-length")) > 12000
  )
    return json({ error: "Invalid sign-in request." }, 403);
  if (!googleWebClient())
    return json({ error: "Google sign-in is not configured." }, 503);
  if (
    limited(
      "google:" +
        String(req.headers.get("x-forwarded-for")?.split(",")[0] || "local"),
      25,
    )
  )
    return json({ error: "Please wait before trying again." }, 429);
  const body = await req.json().catch(() => null);
  const jar = await cookies();
  const cookie = "prysm-google-nonce";
  const flags = {
    httpOnly: true,
    secure: origin.startsWith("https:"),
    sameSite: "lax" as const,
    path: "/",
  };
  if (body?.action === "start") {
    const { secret, nonce } = await newGoogleChallenge();
    jar.set(cookie, secret, { ...flags, maxAge: 600 });
    return json({ nonce });
  }
  if (body?.action !== "verify" || typeof body.token !== "string")
    return json({ error: "Invalid request." }, 400);
  const secret = jar.get(cookie)?.value;
  jar.delete(cookie);
  const user =
    secret && (await googleIdentity(body.token, secret).catch(() => null));
  if (!user)
    return json(
      {
        error:
          "Google couldn’t verify this session. Reload the page and try again.",
      },
      401,
    );
  await revokePasskey(jar.get(keyCookie)?.value);
  if (jar.has(keyCookie)) jar.delete(keyCookie);
  await revokeFirebaseSession(jar.get(firebaseCookie)?.value);
  for (const item of jar.getAll())
    if (/^sb-.*-auth-token(\.\d+)?$/.test(item.name)) jar.delete(item.name);
  jar.set(firebaseCookie, await startFirebaseSession(user), {
    ...flags,
    expires: new Date(user.expires * 1000),
  });
  await recordEvent(user.id, "login");
  return json({ redirect: safePath(body.next) });
}
