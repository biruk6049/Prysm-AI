/**
 * Vercel-compatible hub: replaces WebSocket with in-memory cache.
 * Prices are fetched via REST polling (see /api/market route).
 */
import type { Quote } from "./quotes";

const ticks = new Map<string, Quote>();
const cache = new Map<string, { expires: number; result: Promise<any> }>();

export const hub = {
  ticks,
  cache,
  errors: { Coinbase: 0, Nasdaq: 0 },
  setTick(symbol: string, quote: Quote) {
    ticks.set(symbol, quote);
  },
  getTick(symbol: string) {
    return ticks.get(symbol);
  },
};
