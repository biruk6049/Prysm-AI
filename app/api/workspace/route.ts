import {
  readFirebaseWorkspace,
  saveFirebaseWorkspace,
} from "../../../lib/firebase-server";
import { readyList } from "../../../lib/directory";
import { client, verifiedMember, json, validPost } from "../../../lib/account";
import { assets, research, type Entry, type Data } from "../../../lib/market";
import { readFileSync } from "node:fs";
// Resolve bookmarks from older versions only when the owner opens that workspace.
function loadBookmarks(row: {
  revision: number;
  state?: { saved?: string[]; snapshots?: Record<string, Entry>; day?: string };
}) {
  const state = row.state;
  if (state && Array.isArray(state.saved)) {
    const legacy: Data = {};
    const snapshots = state.snapshots || {};
    for (const id of state.saved) {
      if (typeof id !== "string" || snapshots[id]) continue;
      const [s, d] = id.split(":");
      if (!assets.includes(s) || !/^202[45]-\d{2}-\d{2}$/.test(d)) continue;
      try {
        legacy[s] ??= JSON.parse(readFileSync("public/" + s + ".json", "utf8"));
        snapshots[id] = research(legacy, s, d);
      } catch {
        continue;
      }
    }
    state.snapshots = snapshots;
    delete state.day;
  }
  return json(row);
}
export async function GET() {
  const db = await client(),
    user = await verifiedMember(db);
  if (!user) return json({ error: "Sign in to open a workspace." }, 401);
  if (
    user.id.startsWith("google:") ||
    user.id.startsWith("firebase:") ||
    user.id.startsWith("passkey:")
  )
    return loadBookmarks(await readFirebaseWorkspace(user.id));
  if (!db) return json({ error: "No workspace available." }, 503);
  const { data, error } = await db
    .from("workspaces")
    .select("state,revision")
    .eq("user_id", user.id)
    .maybeSingle();
  return error
    ? json({ error: "Could not load workspace." }, 503)
    : loadBookmarks(data || { revision: 0 });
}
export async function POST(req: Request) {
  if (!validPost(req) || Number(req.headers.get("content-length")) > 1000000)
    return json({ error: "Invalid request" }, 400);
  const db = await client(),
    user = await verifiedMember(db);
  if (!user) return json({ error: "Please sign in again." }, 401);
  const { revision, state, owner } = (await req.json().catch(() => ({}))) || {};
  const list =
    Array.isArray(state?.watch) &&
    state.watch.some((s: string) => !assets.includes(s))
      ? await readyList()
      : null;
  if (
    owner !== user.id ||
    !Number.isSafeInteger(revision) ||
    !state ||
    !Array.isArray(state.watch) ||
    !state.watch.every((s: string) => list?.has(s) || assets.includes(s)) ||
    !assets.includes(state.s)
  )
    return json({ error: "Invalid workspace" }, 400);
  if (
    user.id.startsWith("google:") ||
    user.id.startsWith("firebase:") ||
    user.id.startsWith("passkey:")
  ) {
    const write = await saveFirebaseWorkspace(user.id, revision, state);
    return write
      ? json(write)
      : json({ error: "Save conflict. Export changes and reload." }, 409);
  }
  if (!db) return json({ error: "No workspace available." }, 503);
  const q = db.from("workspaces");
  const { data, error } = await (
    revision
      ? q
          .update({ state, revision: revision + 1 })
          .eq("user_id", user.id)
          .eq("revision", revision)
      : q.insert({ state, user_id: user.id, revision: 1 })
  )
    .select("revision")
    .single();
  return error
    ? json({ error: "Save conflict. Export changes and reload." }, 409)
    : json(data);
}
