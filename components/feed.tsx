"use client";
import { useEffect, useState } from "react";
import type { Feed } from "../lib/quotes";
export function useFeed(symbols = "", compact = false) {
  const [feed, setFeed] = useState<Feed>(),
    [error, setError] = useState(false),
    [id, reload] = useState(0);
  useEffect(() => {
    setFeed(undefined);
    setError(false);
    if (symbols === "-") return;
    let source: EventSource | undefined, timeout: number;
    function fail() {
      // EventSource reconnects automatically. Keep the timestamped last chart.
      setError(true);
    }
    function attach() {
      source?.close();
      window.clearTimeout(timeout);
      if (document.hidden) return;
      source = new EventSource(
        "/api/stream" +
          (symbols
            ? "?symbols=" +
              encodeURIComponent(symbols) +
              (compact ? "&compact=1" : "")
            : ""),
      );
      timeout = window.setTimeout(fail, 30000);
      source.onmessage = (e) => {
        window.clearTimeout(timeout);
        const f: Feed = JSON.parse(e.data);
        if (!Object.keys(f.quotes).length) fail();
        else {
          setFeed((prev) => ({
              ...f,
              references: { ...prev?.references, ...f.references },
            history: { ...prev?.history, ...f.history },
          }));
          setError(false);
        }
        timeout = window.setTimeout(fail, 21000);
      };
      source.onerror = fail;
    }
    attach();
    document.addEventListener("visibilitychange", attach);
    return () => {
      source?.close();
      window.clearTimeout(timeout);
      document.removeEventListener("visibilitychange", attach);
    };
  }, [id, symbols, compact]);
  return { feed, error, retry: () => reload((n) => n + 1) };
}
