import { WebSocket, EnvHttpProxyAgent } from "undici";
import type { Quote } from "./quotes";
import { crypto } from "./market";

function makeHub() {
  const dispatcher = new EnvHttpProxyAgent(),
    clients = new Map<string, number>(),
    ticks = new Map<string, Quote>(),
    sent = new Set<string>();
  let socket: WebSocket | undefined,
    retry: ReturnType<typeof setTimeout> | undefined,
    last = 0;
  function sync() {
    if (!clients.size) {
      socket?.close();
      return;
    }
    if (!socket && !retry) {
      const ws = (socket = new WebSocket(
        "wss://ws-feed.exchange.coinbase.com",
        { dispatcher },
      ));
      last = Date.now();
      ws.onopen = sync;
      ws.onmessage = (e) => {
        last = Date.now();
        const r = JSON.parse(String(e.data));
        if (
          r.type !== "ticker" ||
          !(+r.price > 0 && +r.open_24h > 0) ||
          !sent.has(r.product_id) ||
          Math.abs(last - Date.parse(r.time)) > 900000
        )
          return;
        const base = r.product_id.slice(0, -4),
          s = crypto(base) ? base : r.product_id;
        ticks.set(s, {
          s,
          price: +r.price,
          volume: +r.volume_24h,
          change: (+r.price / +r.open_24h - 1) * 100,
          checked: Date.parse(r.time),
          time: r.time.slice(0, 19).replace("T", " ") + " UTC",
          provider: "Coinbase",
          status: "24h",
        });
      };
      ws.onclose = () => {
        sent.clear();
        socket = undefined;
        retry = setTimeout(() => {
          retry = undefined;
          sync();
        }, 3500);
      };
      ws.onerror = () => ws.close();
    }
    if (socket?.readyState !== 1) return;
    for (const type of ["subscribe", "unsubscribe"]) {
      const ids =
        type === "subscribe"
          ? [...clients.keys()].filter((x) => !sent.has(x))
          : [...sent].filter((x) => !clients.has(x));
      if (ids.length) {
        socket.send(
          JSON.stringify({
            type,
            product_ids: ids,
            channels: ["ticker", "heartbeat"],
          }),
        );
        ids.forEach((x) =>
          type === "subscribe" ? sent.add(x) : sent.delete(x),
        );
      }
    }
  }
  setInterval(() => {
    if (socket && Date.now() - last > 25000) socket.close();
  }, 10000).unref();
  function watch(symbols: string[]) {
    const pairs = symbols
      .filter(crypto)
      .map((s) => (s.endsWith("-USD") ? s : s + "-USD"));
    pairs.forEach((x) => clients.set(x, (clients.get(x) || 0) + 1));
    sync();
    return () => {
      for (const x of pairs) {
        const n = clients.get(x) || 0;
        if (n <= 1) clients.delete(x);
        else clients.set(x, n - 1);
      }
      sync();
    };
  }
  return {
    watch,
    ticks,
    errors: { Coinbase: 0, Nasdaq: 0 },
    cache: new Map<string, { expires: number; result: Promise<any> }>(),
  };
}
const globals = globalThis as typeof globalThis & {
  prysmHub?: ReturnType<typeof makeHub>;
};
export const hub = (globals.prysmHub ??= makeHub());
