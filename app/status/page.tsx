"use client";
import { Public } from "../../components/public";
import { useFeed } from "../../components/feed";
import { assets, names } from "../../lib/market";
export default function Page() {
  const { feed, error, retry } = useFeed();
  return (
    <Public title="Market data status">
      <p>
        Coinbase ticks are grouped once a second. Nasdaq quotes are checked
        every 30 seconds and can be delayed. Timestamps come from the provider
        unless labelled as retrieval time. Price sources and chart histories are
        checked separately.
      </p>
      {feed?.errors && (
        <p>
          Primary quote errors since server start · Coinbase{" "}
          {feed.errors.Coinbase} · Nasdaq {feed.errors.Nasdaq}
        </p>
      )}
      {error && (
        <button className="secondary" onClick={retry}>
          Feed offline · Retry
        </button>
      )}
      <div className="panel logtable">
        {assets.map((s) => {
          const q = feed?.quotes[s];
          return (
            <a key={s} href={"/app?asset=" + s}>
              <b>{names[s]}</b>
              <span>
                {q?.provider || (!feed && !error ? "Checking…" : "Unavailable")}
              </span>
              <small>
                {q?.time} · {q?.status}
              </small>
              <span className={feed?.history[s] ? "up" : ""}>
                {feed?.history[s] ? "Chart ready" : "No chart"}
              </span>
            </a>
          );
        })}
      </div>
    </Public>
  );
}
