import type { Quote } from "./quotes";
import type { Row } from "./market";

export type Timeframe = "15m" | "1h" | "4h" | "1d";
export type Market = "crypto" | "stock" | "forex";
export type AssetRef = { symbol: string; name: string; market: Market };
export type Candle = Row;

export interface MarketDataProvider {
  id: string;
  markets: Market[];
  getQuote(symbol: string): Promise<Quote>;
  getCandles(symbol: string, tf: Timeframe, limit: number): Promise<Candle[]>;
  search(query: string): Promise<AssetRef[]>;
}
