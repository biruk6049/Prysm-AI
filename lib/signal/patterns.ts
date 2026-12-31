import type { Row } from "../market";

// FX variants allow adjacent opens: gaps are uncommon in continuous trading.
export const playbook = {
  "Three Black Crows": "After a rise, three strong down candles close progressively lower near their lows. Each subsequent open falls inside the previous body.",
  "Three White Soldiers": "After a decline, three strong up candles close progressively higher near their highs. Each subsequent open falls inside the previous body.",
  "Bullish Harami": "After a decline, a small up body sits inside a long down body. Selling pressure may be easing.",
  "Bearish Harami": "After a rise, a small down body sits inside a long up body. Buying pressure may be easing.",
  "Bullish Engulfing": "After a decline, a strong up body covers the preceding down body. The wicks need not overlap.",
  "Bearish Engulfing": "After a rise, a strong down body covers the preceding up body. The wicks need not overlap.",
  "Morning Star": "After a decline, a long down candle and a small body near its low are followed by a strong recovery above the first body’s midpoint.",
  "Evening Star": "After a rise, a long up candle and a small body near its high are followed by a strong drop below the first body’s midpoint.",
  "Piercing Line": "After a decline, an up candle opens at or below the preceding close and recovers over half the long down body, without engulfing it.",
  "Dark Cloud Cover": "After a rise, a down candle opens at or above the preceding close and erases over half the long up body, without engulfing it.",
  Hammer: "After a decline, a small body near the high and a lower wick at least twice its size suggest rejection of lower prices.",
  "Hanging Man": "After a rise, a small body near the high and a long lower wick warn of selling pressure despite the recovery.",
  "Shooting Star": "After a rise, a small body near the low and a long upper wick suggest rejection of higher prices.",
  "Inverted Hammer": "After a decline, a small body near the low and a long upper wick show an attempted recovery that needs confirmation.",
  Doji: "The open and close are within 10% of the candle’s range. This suggests indecision and gives no direction on its own.",
};
type Name = keyof typeof playbook;
export function patternLesson(question: string) {
  const text = question.toLowerCase().replace(/\bbulish\b/g, "bullish");
  return Object.entries(playbook).filter(([name]) => text.includes(name.toLowerCase()))
    .map(([name, description]) => `${name}: ${description}`).join("\n");
}

function shape([date, open, high, low, close]: Row) {
  const body = Math.abs(close - open), range = high - low;
  return { date, open, high, low, close, range, body, mid: (open + close) / 2,
    top: Math.max(open, close), bottom: Math.min(open, close),
    upper: high - Math.max(open, close), lower: Math.min(open, close) - low,
    dir: Math.sign(close - open), strong: body >= .6 * range };
}
export function validDaily(rows: Row[]) {
  return rows.every(([date, o, h, l, c], i) => {
    const time = Date.parse(date);
    return /^\d{4}-\d\d-\d\d$/.test(date) && Number.isFinite(time) &&
      new Date(time).toISOString().startsWith(date) && (!i || rows[i - 1][0] < date) &&
      [o,h,l,c].every(n => n > 0 && Number.isFinite(n)) &&
      h >= Math.max(o,c) && l <= Math.min(o,c) && h > l;
  });
}
export function completedDaily(rows: Row[], now: number) {
  const today = new Date(now).toISOString().slice(0, 10);
  const daily = rows.map(([t,o,h,l,c,v]): Row => [t.slice(0, 10),o,h,l,c,v])
    .filter(r => r[0] < today);
  return validDaily(daily) ? daily : [];
}

export function scanPatterns(rows: Row[]) {
  const recent = rows.slice(-8);
  if (recent.length < 8 || !validDaily(recent) || recent.some(([date], i) =>
    i && Date.parse(date) - Date.parse(recent[i - 1][0]) > 4 * 86400000)) return [];
  const bars = recent.map(shape);
  const [a,b,c] = bars.slice(-3);
  const matches: {name: Name; bias: "bullish" | "bearish" | "neutral"; date: string;
    high: number; low: number; description: string}[] = [];
  function add(name: Name, length: number, direction: number) {
    const part = bars.slice(-length);
    matches.push({name, date: c.date, description: playbook[name],
      high: Math.max(...part.map(r => r.high)), low: Math.min(...part.map(r => r.low)),
      bias: direction === 1 ? "bullish" : direction === -1 ? "bearish" : "neutral"});
  }
  // Require three of four closes to move with the prior trend and at least
  // one average range of displacement, excluding the formation itself.
  function trend(length: number) {
    const prior = bars.slice(-length - 5, -length);
    const move = prior[4].close - prior[0].close;
    const dir = Math.sign(move);
    const avg = prior.reduce((s, r) => s + r.range, 0) / 5;
    const count = prior.slice(1).filter((r, i) => dir * (r.close - prior[i].close) > 0).length;
    return Math.abs(move) >= avg && count >= 3 ? dir : 0;
  }
  const d = c.dir, up = d > 0;
  if (c.body <= c.range * .1) {
    add("Doji", 1, 0);
    return matches;
  }
  if (trend(3) === -d && c.strong) {
    if ([a,b,c].every(r => r.strong && r.dir === d && (up ? r.upper : r.lower) <= .2 * r.range)
        && [b,c].every((r,i) => {
          const prev = i ? b : a;
          return r.open >= prev.bottom && r.open <= prev.top && d * (r.close - prev.close) > 0;
        })) add(up ? "Three White Soldiers" : "Three Black Crows", 3, d);
    if (a.dir === -d && a.strong && b.body <= a.body * .3 &&
        d * (b.mid - a.close) <= .2 * a.body && d * (c.close - a.mid) > 0)
      add(up ? "Morning Star" : "Evening Star", 3, d);
  }
  if (trend(2) === -d && b.dir === -d) {
    if (b.strong && c.body <= .5 * b.body && c.top < b.top && c.bottom > b.bottom)
      add(up ? "Bullish Harami" : "Bearish Harami", 2, d);
    if (c.strong && d * (c.open - b.close) <= 0) {
      if (c.body > b.body && d * (c.close - b.open) >= 0)
        add(up ? "Bullish Engulfing" : "Bearish Engulfing", 2, d);
      else if (b.strong && d * (c.close - b.mid) > 0 && d * (c.close - b.open) < 0)
        add(up ? "Piercing Line" : "Dark Cloud Cover", 2, d);
    }
  }
  const prior = trend(1);
  if (prior && c.lower >= 2 * c.body && c.upper <= .1 * c.range)
    add(prior < 0 ? "Hammer" : "Hanging Man", 1, -prior);
  if (prior && c.upper >= 2 * c.body && c.lower <= .1 * c.range)
    add(prior < 0 ? "Inverted Hammer" : "Shooting Star", 1, -prior);
  return matches;
}
