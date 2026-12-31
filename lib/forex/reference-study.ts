import { fxPrice, type Pair, type ReferencePoint } from "./pairs";

// Use only observed daily fixes. Exclude the current point from the comparison
// band so an observation can actually break out of it.
export function referenceStudy(pair: Pair, points?: ReferencePoint[]) {
  if (!points || points.length < 21) return null;
  const last = points.at(-1)!;
  const sample = points.slice(-21);
  if (sample.some(({date,rate},i) => !Number.isFinite(rate) || rate <= 0 ||
    !Number.isFinite(Date.parse(date)) || (i && sample[i-1].date >= date))) return null;
  const previous = sample.slice(0,-1).map(p => p.rate);
  const high = Math.max(...previous), low = Math.min(...previous);
  const mean = (n:number) => sample.slice(-n).reduce((sum,p)=>sum+p.rate,0) / n;
  const fast = mean(5), slow = mean(20);
  const position = last.rate > high ? "above" : last.rate < low ? "below" : "within";
  const bias = last.rate > fast && fast > slow ? "Rising" :
    last.rate < fast && fast < slow ? "Falling" : "Mixed";
  const fmt = (n:number) => fxPrice(pair,n);
  return {high, low, date:last.date, bias, text:
    `${bias} daily references. ${fmt(last.rate)} is ${position} the prior 20 observations’ range (${fmt(low)}–${fmt(high)}). ` +
    `5-point average ${fmt(fast)} · 20-point average ${fmt(slow)}.`};
}
