import type { Signal } from "./schema";

const ny = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York", hourCycle: "h23",
  year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
});
export function eastern(ms: number) {
  const parts = Object.fromEntries(ny.formatToParts(ms).map(p => [p.type, Number(p.value)]));
  return { date: Date.UTC(parts.year, parts.month - 1, parts.day), minutes: parts.hour * 60 + parts.minute };
}

// Nasdaq lastTradeTimestamp is a wall clock in New York, including during DST.
export function nasdaqTime(text: string) {
  const clock = text.replace(/\s+(ES?T|EDT)$/i, "");
  const local = Date.parse(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(clock)
    ? clock.replace(" ", "T") + ":00Z" : clock + " UTC");
  if (!Number.isFinite(local)) return null;
  for (const offset of [4, 5]) {
    const utc = local + offset * 3600000;
    const { date, minutes } = eastern(utc);
    if (date + minutes * 60000 === Math.floor(local / 60000) * 60000) return utc;
  }
  return null;
}

const day = 86400000;
function goodFriday(y: number) {
  // Gregorian computus (Meeus/Jones/Butcher).
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return Date.UTC(y, Math.floor(n / 31) - 1, n % 31 + 1) - 2 * day;
}

export function stockClose(date: number) {
  const d = new Date(date), year = d.getUTCFullYear();
  const fixed = (month: number, n: number) => Date.UTC(year, month - 1, n);
  const observed = (month: number, n: number) => {
    const ms = fixed(month, n), weekday = new Date(ms).getUTCDay();
    return ms + (weekday === 0 ? day : weekday === 6 && month !== 1 ? -day : 0);
  };
  const nth = (month: number, weekday: number, week: number) =>
    fixed(month, 1 + 7 * (week - 1) + (7 + weekday - new Date(fixed(month, 1)).getUTCDay()) % 7);
  const thanksgiving = nth(11, 4, 4);
  if ([0, 6].includes(d.getUTCDay()) || [
    observed(1, 1), nth(1, 1, 3), nth(2, 1, 3), goodFriday(year),
    fixed(5, 31) - (new Date(fixed(5, 31)).getUTCDay() + 6) % 7 * day,
    observed(6, 19), observed(7, 4), nth(9, 1, 1), thanksgiving, observed(12, 25),
  ].includes(date)) return 0;
  return [fixed(7, 3), thanksgiving + day, fixed(12, 24)].includes(date) ? 780 : 960;
}

export function marketOpen(market: Signal["market"], now: number, symbol = "") {
  if (!Number.isFinite(now)) return false;
  if (market === "crypto") return true;
  const { date, minutes } = eastern(now);
  if (market === "stock") return minutes >= 570 && minutes < stockClose(date);
  const weekday = new Date(date).getUTCDay();
  const metal = /^XA[UG]\//.test(symbol);
  if (weekday === 6 || (weekday === 5 && minutes >= 1020)) return false;
  if (weekday === 0) return minutes >= (metal ? 1080 : 1020);
  return !metal || minutes < 1020 || minutes >= 1080;
}
