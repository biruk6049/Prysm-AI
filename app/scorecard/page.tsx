"use client";
import { Public } from "../../components/public";
import { useFeed } from "../../components/feed";
import { useRecords } from "../../components/snapshot";
import { cash, date, assets } from "../../lib/market";
import { useState } from "react";
import { SignalLog, useSignals } from "../../components/signal/log";
export default function Page() {
  const signals = useSignals();
  const { feed } = useFeed(),
    { archive, error } = useRecords(!!feed),
    [s, set] = useState("");
  const list =
    archive?.rows.filter((v) => !s || JSON.parse(v.body).s === s) || [];
  return (
    <Public title="Data scorecard">
      <SignalLog {...signals} />
      <h2>Market snapshots</h2>
      <p>
        Each hour that Prysm is in use, the first available snapshot for each
        viewed asset is locked. This archive measures data coverage. It contains
        no forecasts or performance claims.
      </p>
      {archive && archive.count > 0 ? (
        <>
          <div className="rays">
            {[
              ["Snapshots", archive.count],
              ["Assets", archive.symbols],
              ["Tracking since", date(archive.first!)],
            ].map(([k, v]) => (
              <section key={k}>
                <small>{k}</small>
                <h2>{v}</h2>
              </section>
            ))}
          </div>
          <div className="row between">
            <h2>Recent records</h2>
            <select
              aria-label="Filter by symbol"
              onChange={(e) => set(e.target.value)}
            >
              <option value="">All assets</option>
              {assets.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </div>
          <div className="panel logtable">
            {list.map(({ id, body }) => {
              const r = JSON.parse(body);
              return (
                <a key={id} href={"/snapshot/" + id}>
                  <b>{r.s}</b>
                  <span>{cash(r.price)}</span>
                  <small>
                    {r.provider} · {r.locked.slice(0, 16).replace("T", " ")} UTC
                  </small>
                  <span className="up">Verify →</span>
                </a>
              );
            })}
            {!list.length && (
              <p>No matching snapshots in the latest 64 records.</p>
            )}
          </div>
        </>
      ) : (
        <p>
          {error
            ? "Archive unavailable. Reload to retry."
            : "Waiting for the first recorded snapshot."}
        </p>
      )}
    </Public>
  );
}
