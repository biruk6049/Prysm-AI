import { z } from "../validation";

const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
export const preferences = z.strictObject({
  displayName: z.string().trim().max(36).regex(/^[^\p{Cc}]*$/u),
  language: z.enum(["en", "am"]),
  timezone: z.string().max(70).refine(zone => {
    try { new Intl.DateTimeFormat("en", { timeZone: zone }); return !!zone; }
    catch { return false; }
  }),
  theme: z.enum(["system", "light", "dark"]),
  compact: z.boolean(),
  reducedMotion: z.boolean(),
  chart: z.enum(["line", "candles"]),
  volume: z.boolean(),
  defaultMarket: z.enum(["All", "Stocks", "Crypto", "Forex"]),
  balance: z.number().min(1).max(1e10),
  riskPercent: z.number().min(0.01).max(10),
  maxPositions: z.number().int().min(1).max(100),
  minRR: z.number().min(0).max(20),
  horizon: z.enum(["scalp", "intraday", "swing", "position"]),
  detail: z.enum(["brief", "standard", "detailed"]),
  emailAlerts: z.boolean(),
  inApp: z.boolean(),
  quietHours: z.boolean(),
  quietStart: time,
  quietEnd: time,
  analytics: z.boolean(),
  shareScorecard: z.boolean(),
  saveHistory: z.boolean(),
});
export type Preferences = z.infer<typeof preferences>;
export const defaults: Preferences = {
  displayName: "", language: "en", timezone: "UTC", theme: "system",
  compact: false, reducedMotion: false, chart: "line", volume: true, defaultMarket: "All",
  balance: 10000, riskPercent: 1, maxPositions: 5, minRR: 0, horizon: "swing",
  detail: "standard", emailAlerts: false, inApp: true, quietHours: false,
  quietStart: "22:00", quietEnd: "07:00", analytics: false, shareScorecard: false, saveHistory: true,
};
export const change = z.strictObject({
  revision: z.number().int().nonnegative(),
  preferences,
});
export type Settings = z.infer<typeof change>;
