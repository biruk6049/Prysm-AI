import { z } from "../validation";

const zone = z.object({ low: z.number(), high: z.number() }).nullable();
export const SignalSchema = z.object({
  action: z.enum(["BUY", "SELL", "HOLD", "WAIT"]),
  confidence: z.number().min(0).max(100),
  horizon: z.enum(["scalp", "intraday", "swing", "position"]),
  timeframe: z.string().trim().min(1).max(24),
  entry_zone: zone,
  invalidation: z.number().nullable(),
  target_zone: zone,
  risk_reward: z.number().nullable(),
  thesis: z.string().trim().min(1).max(280),
  counter_argument: z.string().trim().max(280),
  evidence: z.array(z.string().trim().min(1).max(400)).min(2).max(5),
  data_as_of: z.string().datetime(),
  market: z.enum(["crypto", "stock", "forex"]),
  symbol: z.string().trim().min(1).max(32),
});
export type Signal = z.infer<typeof SignalSchema>;

export const AnalysisSchema = z.object({
  signal: SignalSchema,
  explanation: z.string().trim().min(1).max(3500),
});
export type Verdict = { signal: Signal; reason?: string; hash: string };
