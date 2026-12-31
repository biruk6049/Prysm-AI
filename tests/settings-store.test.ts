import test from "node:test";
import assert from "node:assert/strict";
import { defaults } from "../lib/settings/schema";

test("settings storage derives the owner server-side and matches the revision on every update", async t => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://offline.invalid";
  process.env.SUPABASE_SECRET_KEY = "test-only";
  const owner = "firebase:project:example";
  let revision = 0;
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlString = typeof input === "string" ? input : (input as any).url ?? String(input);
    const url = new URL(urlString);
    const initOpts = init as RequestInit | undefined;
    assert.equal(url.origin + url.pathname, "https://offline.invalid/rest/v1/user_settings");
    if (initOpts?.method === "POST") {
      const body = JSON.parse(initOpts.body as string);
      assert.equal(body.owner, owner);
      if (revision) return Response.json({ code: "23505" }, { status: 409 });
      revision = body.revision;
      return Response.json([{ revision }]);
    }
    assert.equal(url.searchParams.get("owner"), `eq.${owner}`);
    if (initOpts?.method === "GET") return Response.json(revision ? [{ preferences: { language: "am" }, revision }] : []);
    assert.equal(initOpts?.method, "PATCH");
    const body = JSON.parse(initOpts.body as string);
    assert.equal("owner" in body, false);
    if (url.searchParams.get("revision") !== `eq.${revision}`) return Response.json([]);
    revision = body.revision;
    return Response.json([{ revision }]);
  });
  const { readSettings, saveSettings } = await import("../lib/settings/store");
  const original = await readSettings(owner);
  assert.deepEqual(original, { preferences: defaults, revision: 0 });
  assert.equal(await saveSettings(owner, original), 1);
  assert.equal(await saveSettings(owner, original), null);
  const saved = await readSettings(owner);
  assert.deepEqual(saved.preferences, { ...defaults, language: "am" });
  assert.equal(await saveSettings(owner, saved), 2);
  assert.equal(await saveSettings(owner, saved), undefined);
});
