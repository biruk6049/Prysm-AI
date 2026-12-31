import { randomBytes, createHash } from "node:crypto";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type RegistrationResponseJSON,
  type AuthenticationResponseJSON,
} from "@simplewebauthn/server";
import { sbOpt, supabase } from "./db";

export const keyCookie = "prysm-passkey";
export const ceremonyCookie = "prysm-ceremony";
export const sessionSeconds = 86400;
const token = () => randomBytes(32).toString("base64url");
const digest = (s: string) => createHash("sha256").update(s).digest("hex");

export async function beginPasskey(origin: string, name: string | null) {
  const rpID = new URL(origin).hostname;
  const registering = name !== null;
  const owner = registering ? token() : "";
  const options = registering
    ? await generateRegistrationOptions({
        rpID,
        rpName: "Prysm",
        userName: name + " · " + owner.slice(0, 6),
        userDisplayName: name,
        userID: new Uint8Array(Buffer.from(owner, "base64url")),
        timeout: 90000,
        attestationType: "none",
        authenticatorSelection: {
          residentKey: "required",
          userVerification: "required",
        },
      })
    : await generateAuthenticationOptions({
        rpID,
        timeout: 90000,
        userVerification: "required",
      });
  const id = token();
  const expires = Math.floor(Date.now() / 1000) + 180;
  const { error } = await supabase.from("pk_challenges").insert({
    digest: digest(id),
    origin,
    challenge: options.challenge,
    owner,
    name: name || "",
    expires,
  });
  if (error) throw error;
  return { options, id };
}

export async function finishPasskey(
  origin: string,
  id: string,
  response: RegistrationResponseJSON | AuthenticationResponseJSON,
) {
  const row = await sbOpt<{
    challenge: string;
    owner: string;
    name: string;
  }>(
    supabase
      .from("pk_challenges")
      .delete()
      .eq("digest", digest(id))
      .eq("origin", origin)
      .gt("expires", Math.floor(Date.now() / 1000))
      .select("challenge, owner, name")
      .maybeSingle(),
  );
  if (!row || !response?.id || typeof response.id !== "string") return null;

  const rp = new URL(origin).hostname;
  const expected = {
    expectedChallenge: row.challenge,
    expectedOrigin: origin,
    expectedRPID: rp,
    requireUserVerification: true,
  };

  let owner = row.owner;
  if (owner) {
    const registration = await verifyRegistrationResponse({
      ...expected,
      response: response as RegistrationResponseJSON,
    });
    if (!registration.verified || !registration.registrationInfo) return null;
    const c = registration.registrationInfo.credential;
    if (c.id !== response.id) return null;
    const { error } = await supabase.from("pk_credentials").insert({
      credential_id: c.id,
      rp,
      owner,
      name: row.name,
      public_key: "\\x" + Buffer.from(c.publicKey).toString("hex"),
      counter: c.counter,
    });
    if (error) return null;
  } else {
    const stored = await sbOpt<{
      owner: string;
      public_key: string;
      counter: number;
    }>(
      supabase
        .from("pk_credentials")
        .select("owner, public_key, counter")
        .eq("credential_id", response.id)
        .eq("rp", rp)
        .maybeSingle(),
    );
    if (!stored || !/^\\x(?:[0-9a-f]{2})+$/i.test(stored.public_key)) return null;
    const auth = await verifyAuthenticationResponse({
      ...expected,
      response: response as AuthenticationResponseJSON,
      credential: {
        id: response.id,
        publicKey: new Uint8Array(Buffer.from(stored.public_key.slice(2), "hex")),
        counter: stored.counter,
      },
    });
    if (!auth.verified) return null;
    const { error } = await supabase
      .from("pk_credentials")
      .update({ counter: auth.authenticationInfo.newCounter })
      .eq("credential_id", response.id)
      .eq("counter", stored.counter)
      .select("credential_id").single();
    if (error) return null;
    owner = stored.owner;
  }

  const session = token();
  const { error } = await supabase.from("pk_sessions").insert({
    digest: digest(session),
    owner,
    expires: Math.floor(Date.now() / 1000) + sessionSeconds,
  });
  if (error) return null;
  return { session, registered: !!row.owner, memberId: `passkey:${owner}` };
}

export async function passkeyMember(value: string, origin: string) {
  if (!/^[\w-]{43}$/.test(value)) return null;
  const rp = new URL(origin).hostname;
  const row = await sbOpt<{
    owner: string;
    pk_credentials: { name: string };
  }>(
    supabase
      .from("pk_sessions")
      .select("owner, pk_credentials!inner(name)")
      .eq("digest", digest(value))
      .eq("pk_credentials.rp", rp)
      .gt("expires", Math.floor(Date.now() / 1000))
      .maybeSingle(),
  );
  return row
    ? {
        id: "passkey:" + row.owner,
        email: "",
        user_metadata: { display_name: row.pk_credentials.name },
      }
    : null;
}

export async function revokePasskey(value?: string) {
  if (value) {
    const { error } = await supabase.from("pk_sessions").delete().eq("digest", digest(value));
    if (error) throw error;
  }
}
