"use client";
import { useState, useEffect } from "react";
import {
  ShieldCheck,
  Download,
  Link as LinkIcon,
  LockKeyhole,
  ArrowUpRight,
} from "lucide-react";
import { cash, date, names, percent } from "../lib/market";
export type RecordRow = { id: string; body: string };
export type Archive = {
  rows: RecordRow[];
  count: number;
  symbols: number;
  first: string | null;
};
export function useRecords(update?: unknown) {
  const [archive, set] = useState<Archive>(),
    [error, fail] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    fetch("/api/records", { signal: c.signal })
      .then(async (r) => {
        if (!r.ok) throw Error("Archive unavailable");
        return r.json();
      })
      .then((v) => {
        if (!Array.isArray(v?.rows)) throw Error("Invalid archive");
        set(v);
        fail(false);
      })
      .catch(() => {
        if (!c.signal.aborted) fail(true);
      });
    return () => c.abort();
  }, [update]);
  return { archive, error };
}
export function Prism({
  row,
  full = false,
}: {
  row: RecordRow;
  full?: boolean;
}) {
  const r = JSON.parse(row.body),
    [d, o, h, l, c, v] = r.candle;
  const [verified, check] = useState(""),
    [copied, copy] = useState("");
  const moment = new Date(r.locked).toUTCString();
  async function verify() {
    try {
      const bytes = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(row.body),
      );
      const hash = Array.from(new Uint8Array(bytes), (b) =>
        b.toString(16).padStart(2, "0"),
      ).join("");
      check(hash === row.id ? "Hash matches" : "Mismatch detected");
    } catch {
      check("Verification requires HTTPS");
    }
  }
  function download() {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#0b0f14";
    ctx.fillRect(0, 0, 1200, 630);
    const text = (s: string, y: number, size = 28, accent = false) => {
      ctx.font = "600 " + size + "px sans-serif";
      ctx.fillStyle = accent ? "#C6F432" : "#F3F2ED";
      ctx.fillText(s, 64, y, 1070);
    };
    text("prysm   /   MARKET SNAPSHOT", 85, 30, true);
    text(names[r.s] + "  ·  " + r.s, 200, 55);
    text(cash(r.price) + "    " + percent(r.change), 307, 80);
    text(r.provider + "  ·  " + r.time + "  ·  " + r.status, 390);
    text("Recorded " + moment, 465, 24);
    text("SHA-256   " + row.id, 505, 20, true);
    text("Prysm · Market snapshot", 573, 23);
    const a = document.createElement("a");
    a.href = canvas.toDataURL();
    a.download = "Prysm-" + r.s + "-" + row.id.slice(0, 8) + ".png";
    a.click();
  }
  return (
    <div className="prismview panel">
      <div className="row between">
        <h2>
          {names[r.s]} <small>{r.s}</small>
        </h2>
        <span className="row lock">
          <LockKeyhole size={14} />
          Locked snapshot
        </span>
      </div>
      <div className="rays">
        {[
          ["Quote", cash(r.price), r.provider + " · " + r.time],
          ["Change", percent(r.change), r.status],
          [
            "Daily range",
            cash(l) + " – " + cash(h),
            r.chartSource + " · " + date(d),
          ],
        ].map(([k, value, source]) => (
          <section key={k}>
            <small>{k}</small>
            <h3>{value}</h3>
            <small>{source}</small>
          </section>
        ))}
      </div>
      <p>
        The {date(d)} candle opened at {cash(o)} and last recorded {cash(c)} on
        volume of {Math.round(v).toLocaleString("en-US")}. The quote and daily
        candle can have different timestamps.
      </p>
      <small>Recorded {moment}</small>
      {full && (
        <>
          <code className="digest">SHA-256 · {row.id}</code>
          <p>
            Verify Lock checks the saved text against its fingerprint. It cannot
            verify the accuracy of the original source.
          </p>
        </>
      )}
      <div className="row buttons">
        <button className="primary" onClick={verify}>
          <ShieldCheck />
          Verify lock
        </button>
        {full ? (
          <>
            <button className="secondary" onClick={download}>
              <Download />
              PNG
            </button>
            <button
              className="secondary"
              onClick={() =>
                navigator.clipboard
                  .writeText(location.href)
                  .then(() => copy("Copied"))
                  .catch(() => copy("Copy the address bar"))
              }
            >
              <LinkIcon />
              {copied || "Copy link"}
            </button>
          </>
        ) : (
          <a className="secondary" href={"/snapshot/" + row.id}>
            Open record <ArrowUpRight />
          </a>
        )}
      </div>
      {verified && (
        <strong
          className={verified === "Hash matches" ? "up" : "down"}
          role="status"
        >
          {verified}
        </strong>
      )}
    </div>
  );
}
