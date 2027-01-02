// Adapted from Jake Schincariol's Day Trader skill. See licenses/day-trader-skill.txt.
import { assets, crypto } from "../market";
import { eastern, stockClose } from "../signal/hours";
import { newsRisk } from "../forex/calendar";

export const stocks = assets.filter(s => !crypto(s));
export const iso = (date: number) => new Date(date).toISOString().slice(0, 10);
export const clock = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
export const barTime = (slot: number) => clock(570 + 5 * (slot + 1));
const cents = (price: number) => Math.round(price * 100 + 1e-8);

function wilder(closes: number[]) {
  let gain = 0, loss = 0;
  for (let i = 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    gain = (i > 14 ? 13 / 14 : 1) * gain + Math.max(diff, 0);
    loss = (i > 14 ? 13 / 14 : 1) * loss + Math.max(-diff, 0);
  }
  return loss ? 100 - 100 / (1 + gain / loss) : gain ? 100 : 50;
}

export function dailySetups(c: number[]) {
  if (c.length < 30 || c.some(v => !(v > 0 && Number.isFinite(v)))) return [];
  const mean = (values: number[]) => values.reduce((sum, n) => sum + n, 0) / values.length;
  const prev = c.slice(-21, -1), last = c.at(-1)!, five = c.slice(-5);
  const tags: string[] = [];
  if (last > Math.max(...prev)) tags.push("20-day breakout");
  if (c.at(-6)! / c.at(-16)! > 1.1 && (Math.max(...five) - Math.min(...five)) / last < .05)
    tags.push("Bull flag");
  if (c.at(-2)! < mean(prev) && last > mean(c.slice(-20))) tags.push("20-day average reclaim");
  if (wilder(c) < 30) tags.push("Oversold");
  if (wilder(c.slice(0, -1)) < 30 && last > c.at(-2)!) tags.push("Oversold bounce");
  return tags;
}

export type Bar = { slot: number; high: number; low: number; close: number; volume: number; end: number };
export type Session = { date: string; close: number; bars: Bar[] };
export type Rule = { stop: "mid" | "low"; reward: number };
export type Plan = {
  symbol: string; date: string; slot: number; entry: number; stop: number; target: number;
  flat: number; rule: Rule;
};

export function openingRange(session: Session) {
  const first = session.bars.slice(0, 3);
  if (first.length < 3 || first.some((b, i) => b.slot !== i)) return;
  return { high: Math.max(...first.map(b => b.high)), low: Math.min(...first.map(b => b.low)) };
}

export function breakout(symbol: string, session: Session, rule: Rule, cutoff = session.close - 30): Plan | undefined {
  const range = openingRange(session);
  if (!range) return;
  for (let i = 3; i < session.bars.length; i++) {
    const b = session.bars[i];
    // A gap before the break means we cannot identify the first close.
    if (b.slot !== i || 570 + 5 * (i + 1) > cutoff) return;
    if (b.close <= range.high) continue;
    const entry = cents(b.close);
    const level = rule.stop === "low" ? range.low : (range.low + range.high) / 2;
    const stop = Math.floor(Math.round(level * 1e6) / 1e4);
    const risk = entry - stop;
    if (stop <= 0 || risk <= 0 || risk / entry < .0005 || !Number.isFinite(rule.reward) || rule.reward < 1) return;
    return { symbol, date: session.date, slot: i, entry: entry / 100, stop: stop / 100,
      target: (entry + Math.round(rule.reward * risk)) / 100, flat: session.close - 5, rule };
  }
}

export function outcome(plan: Plan, bars: Bar[], until = plan.flat) {
  let next = plan.slot + 1;
  for (const bar of bars) {
    if (bar.slot < next) continue;
    if (bar.slot !== next++) return "Gap";
    if (bar.low <= plan.stop) return "Stop";
    if (bar.high >= plan.target) return "Target";
    if (570 + 5 * (bar.slot + 1) >= until) return "Flat";
  }
  return "Open";
}

export function snapshot(symbol: string, session: Session, past: Session[], rule: Rule) {
  const range = openingRange(session), last = session.bars.at(-1)!;
  const plan = breakout(symbol, session, rule);
  const tags = dailySetups(past.filter(d => d.date < session.date && d.bars.length === (d.close - 570) / 5)
    .map(d => d.bars.at(-1)!.close));
  const status = plan ? outcome(plan, session.bars)
    : session.bars.some((b, i) => b.slot !== i) ? "Gap"
    : !range ? "Forming"
    : session.bars.some(b => b.close > range.high && 575 + 5 * b.slot <= session.close - 30) ? "Too tight"
    : 575 + 5 * last.slot >= session.close - 30 ? "Expired" : "Waiting";
  return { symbol, date: session.date, last, range, plan, status, tags };
}
export type Snapshot = ReturnType<typeof snapshot>;

export const defaultLimits = { budget: 5000, loss: 50, daily: 150, trades: 3, position: 75, reserve: 10, order: 4000, minR: 1 };
export type Limits = typeof defaultLimits;
export type Ticket = {
  plan: Plan; shares: number; cost: number; loss: number; practice: boolean;
};

export function sizeTicket(view: Snapshot, limits: Limits, tickets: Ticket[], now: number) {
  const { plan, last, status } = view;
  if (!plan) return { block: "A confirmed breakout is required." };
  const { date, minutes } = eastern(now);
  const practice = plan.date < iso(date) || (plan.date === iso(date) && minutes >= plan.flat + 5);
  if (!practice) {
    if (plan.date !== iso(date) || minutes < 585 || minutes > plan.flat - 25 ||
      minutes >= stockClose(date)) return { block: "Outside the entry window." };
    if (newsRisk(now)) return { block: "Scheduled news within 30 minutes." };
    if (status !== "Open" || now < last.end || now - last.end > 300000 || last.slot !== plan.slot)
      return { block: "This trigger has expired. Only the latest completed bar is eligible." };
  }
  if (status === "Gap" || (practice && status === "Open")) return { block: "Missing bars prevent a reliable replay." };
  const { budget, loss, daily, position, reserve, order, trades, minR } = limits;
  if (!Object.values(limits).every(n => Number.isFinite(n) && n >= 0 && n <= 1e9) ||
    !budget || !loss || !daily || !position || !order || position > 100 || reserve >= 100 ||
    !Number.isInteger(trades) || trades < 1 || minR < 1) return { block: "Check your budget and risk limits." };
  const prior = tickets.filter(t => t.plan.date === plan.date);
  if (prior.some(t => t.plan.symbol === plan.symbol)) return { block: "Already logged for this session." };
  if (prior.length >= trades) return { block: "Daily trade limit reached." };
  const entry = cents(plan.entry), risk = entry - cents(plan.stop);
  if (risk <= 0 || (cents(plan.target) - entry) / risk < minR) return { block: "Below minimum reward to risk." };
  const cash = Math.floor(cents(budget) * (100 - reserve) / 100) - prior.reduce((s, t) => s + cents(t.cost), 0);
  const shares = Math.floor(Math.min(cents(loss) / risk, cents(budget) * position / 100 / entry,
    cents(order) / entry, cash / entry));
  if (shares <= 0 || shares * entry < 500) return { block: "No whole shares fit the cash, position and risk limits ($5 minimum)." };
  if (shares * risk + prior.reduce((s, t) => s + cents(t.loss), 0) > cents(daily))
    return { block: "Combined planned losses exceed the daily cap." };
  return { ticket: { plan, shares, cost: shares * entry / 100, loss: shares * risk / 100, practice } };
}
