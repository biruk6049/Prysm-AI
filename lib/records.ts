import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import type { Feed } from "./quotes";
import { source } from "./market";
let connection: DatabaseSync | undefined;
function db() {
  if (!connection) {
    const c = new DatabaseSync(process.env.PRYSM_DB || "prysm.sqlite");
    c.exec(`pragma busy_timeout=5000;
 create table if not exists observations(id text primary key,slot text unique,locked text not null,body text not null);
 create trigger if not exists no_edit before update on observations begin select raise(abort,'Immutable record'); end;
 create trigger if not exists no_delete before delete on observations begin select raise(abort,'Immutable record'); end;
 create table if not exists usage(day text,owner text,kind text,n integer,primary key(day,owner,kind));`);
    connection = c;
  }
  return connection;
}
export function usage(
  owner: string,
  kind: string,
  max: number,
  increment = false,
) {
  const day = new Date().toISOString().slice(0, 10);
  if (increment) {
    const res = db()
      .prepare(
        "insert into usage values(?,?,?,1) on conflict(day,owner,kind) do update set n=n+1 where n<? returning n",
      )
      .get(day, owner, kind, max);
    return res ? Number(res.n) : -1;
  }
  return Number(
    db()
      .prepare("select n from usage where day=? and owner=? and kind=?")
      .get(day, owner, kind)?.n || 0,
  );
}
export function record(feed: Feed) {
  const c = db(),
    now = new Date().toISOString();
  const add = c.prepare(
    "insert or ignore into observations(id,slot,locked,body) values(?,?,?,?)",
  );
  for (const [s, q] of Object.entries(feed.quotes)) {
    const candle = feed.history[s]?.at(-1);
    if (!candle) continue;
    const body = JSON.stringify({
      locked: now,
      s,
      price: q.price,
      change: q.change,
      provider: q.provider,
      time: q.time,
      status: q.status,
      candle,
      chartSource: source(s),
    });
    const id = createHash("sha256").update(body).digest("hex");
    add.run(id, s + now.slice(0, 13), now, body);
  }
}
export function recent() {
  const c = db();
  return {
    rows: c
      .prepare("select id,body from observations order by rowid desc limit 64")
      .all(),
    ...c
      .prepare(
        "select count(*) as count,min(locked) as first,count(distinct substr(slot,1,length(slot)-13)) as symbols from observations",
      )
      .get(),
  };
}
export function find(hash: string) {
  return db()
    .prepare("select id,body from observations where id=?")
    .get(hash) as { id: string; body: string } | undefined;
}
