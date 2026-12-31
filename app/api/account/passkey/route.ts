import { cookies } from "next/headers";
import { recordEvent } from "../../../../lib/settings/store";
import {
  json,
  limited,
  origin,
  safePath,
  validPost,
} from "../../../../lib/account";
import {
  beginPasskey,
  finishPasskey,
  keyCookie,
  ceremonyCookie,
  revokePasskey,
  sessionSeconds,
} from "../../../../lib/passkeys";
import {
  firebaseCookie,
  revokeFirebaseSession,
} from "../../../../lib/firebase-server";

export async function POST(req: Request) {
  const configured = new URL(origin);
  if (
    !validPost(req) ||
    req.headers.get("origin") !== configured.origin ||
    (configured.protocol !== "https:" && configured.hostname !== "localhost")
  )
    return json(
      { error: "Open the original Prysm address in a secure browser tab." },
      403,
    );
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] || "local";
  if (limited("passkey:" + ip, 36))
    return json({ error: "Please wait a minute before trying again." }, 429);
  const max = 65536;
  if (Number(req.headers.get("content-length")) > max)
    return json({ error: "Response too large." }, 413);
  const raw = await req.text();
  if (raw.length > max) return json({ error: "Response too large." }, 413);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid request." }, 400);
  }
  const jar = await cookies();
  const cookie = {
    secure: configured.protocol === "https:",
    sameSite: "lax" as const,
    httpOnly: true,
    path: "/",
  };
  if (body?.action === "register" || body?.action === "login") {
    const signup = body.action === "register";
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (
      signup &&
      (body.accepted !== true ||
        !name ||
        name.length > 36 ||
        /[\x00-\x1F\x7F]/.test(name))
    )
      return json({ error: "Enter a display name and accept the terms." }, 400);
    const { options, id } = await beginPasskey(
      configured.origin,
      signup ? name : null,
    );
    jar.set(ceremonyCookie, id, { ...cookie, maxAge: 180 });
    return json({ options });
  }
  if (body?.action !== "verify")
    return json({ error: "Invalid request." }, 400);
  const id = jar.get(ceremonyCookie)?.value;
  jar.delete(ceremonyCookie);
  const result =
    id &&
    (await finishPasskey(configured.origin, id, body.credential).catch(
      () => null,
    ));
  if (!result)
    return json(
      {
        error:
          "We couldn’t verify that passkey. Start again in this tab with your saved Prysm passkey.",
      },
      401,
    );
  await revokePasskey(jar.get(keyCookie)?.value);
  if (jar.has(firebaseCookie)) {
    await revokeFirebaseSession(jar.get(firebaseCookie)?.value);
    jar.delete(firebaseCookie);
  }
  for (const c of jar.getAll())
    if (/^sb-.*-auth-token(\.\d+)?$/.test(c.name)) jar.delete(c.name);
  jar.set(keyCookie, result.session, { ...cookie, maxAge: sessionSeconds });
  await recordEvent(result.memberId, "login");
  const target = safePath(body.next);
  return json({
    redirect: result.registered
      ? "/onboarding?next=" + encodeURIComponent(target)
      : target,
  });
}
