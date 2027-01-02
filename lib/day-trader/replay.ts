// Port of trader-timemachine (MIT, Jake Schincariol). See licenses/day-trader-skill.txt.
import { MersenneTwister19937 } from "random-js";
import { breakout, outcome, type Plan, type Session } from "./setup";

export function replay(plan: Plan, days: Session[], until = plan.flat) {
  const sessions = days.filter(d => d.date < plan.date && d.close === 960 &&
    d.bars.length === 78 && d.bars.every((b, i) => b.slot === i));
  const last = (until - 570) / 5 - 1;
  if (sessions.length < 20 || last <= plan.slot || last > 77 || !Number.isInteger(last) ||
    !days.some(d => d.date === plan.date && d.bars.some(b => b.slot === plan.slot))) return;
  const pool = sessions.map(({ bars }) => bars.map((bar, i) => {
    const prev = bars[Math.max(i - 1, 0)].close;
    return { high: bar.high / prev, low: bar.low / prev, close: bar.close / prev };
  }));
  // Match the upstream Python seed and bounded draws so the same candles reproduce the run.
  const rng = MersenneTwister19937.seedWithArray([19]);
  function pick(count: number) {
    const shift = Math.clz32(count);
    let value;
    do { value = rng.next() >>> shift; } while (value >= count);
    return value;
  }
  const { entry, stop, target } = plan;
  const risk = entry - stop, reward = (target - entry) / risk;
  const n = 10000;
  const counts = { Target: 0, Stop: 0, Flat: 0 };
  let total = 0, green = 0;
  const closes: number[] = [];
  for (let path = 0; path < n; path++) {
    let price = entry, hit: keyof typeof counts = "Flat";
    for (let i = plan.slot + 1; i <= last; i++) {
      const slot = Math.min(77, Math.max(1, i + pick(5) - 2));
      const bar = pool[pick(pool.length)][slot];
      if (hit === "Flat") {
        if (price * bar.low <= stop) hit = "Stop";
        else if (price * bar.high >= target) hit = "Target";
      }
      price *= bar.close;
    }
    counts[hit]++;
    const r = hit === "Target" ? reward : hit === "Stop" ? -1 : (price - entry) / risk;
    if (r > 0) green++;
    total += r;
    closes.push(price);
  }
  closes.sort((a, b) => a - b);
  const history = { Target: 0, Stop: 0, Flat: 0 };
  for (const session of sessions) {
    const past = breakout(plan.symbol, session, plan.rule, Math.min(session.close - 30, until - 5));
    if (!past) continue;
    const hit = outcome(past, session.bars, until);
    if (hit !== "Gap") history[hit === "Open" ? "Flat" : hit]++;
  }
  const resolved = counts.Target + counts.Stop;
  const edge = counts.Target / resolved - 1 / (1 + reward);
  const verdict = !resolved ? "Neither level reached" : Math.abs(edge) < .05 ? "Near break-even"
    : edge > 0 ? "Above break-even on resolved paths" : "Below break-even on resolved paths";
  return { n, seed: 19, sessions: sessions.length, until, counts, history, green,
    avgR: total / n, p5: closes[500], median: closes[5000], p95: closes[9500], verdict };
}
export type Replay = ReturnType<typeof replay>;
