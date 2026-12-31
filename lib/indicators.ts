import type { Row } from "./market";

/** Simple Moving Average over the last `period` closes. */
export function sma(rows: Row[], period: number): number | null {
  if (rows.length < period) return null;
  const slice = rows.slice(-period);
  const sum = slice.reduce((acc, r) => acc + r[4], 0);
  return sum / period;
}

/** Exponential Moving Average. `rows` ordered oldest→newest. */
export function ema(rows: Row[], period: number): number | null {
  if (rows.length === 0) return null;
  const k = 2 / (period + 1);
  let e = rows[0][4];
  for (let i = 1; i < rows.length; i++) {
    e = rows[i][4] * k + e * (1 - k);
  }
  return e;
}

/**
 * Relative Strength Index (14-period default).
 * Returns RSI value (0-100) or null if insufficient data.
 */
export function rsi(rows: Row[], period = 14): number | null {
  if (rows.length < period + 1) return null;
  let gains = 0;
  let losses = 0;
  for (let i = rows.length - period; i < rows.length; i++) {
    const change = rows[i][4] - rows[i - 1][4];
    if (change > 0) gains += change;
    else losses -= change;
  }
  const avgGain = gains / period;
  const avgLoss = losses / period;
  if (avgLoss === 0) return avgGain === 0 ? 50 : 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

/**
 * MACD (Moving Average Convergence Divergence).
 * Returns { macd, signal, histogram } or null if insufficient data.
 * Defaults: fast=12, slow=26, signal=9.
 */
export function macd(
  rows: Row[],
  fast = 12,
  slow = 26,
  signalPeriod = 9,
): { macd: number; signal: number; histogram: number } | null {
  if (rows.length < slow + signalPeriod) return null;

  const closes = rows.map((r) => r[4]);

  const emaFast = emaSeries(closes, fast);
  const emaSlow = emaSeries(closes, slow);

  const macdLine: number[] = [];
  for (let i = 0; i < closes.length; i++) {
    macdLine.push((emaFast[i] ?? 0) - (emaSlow[i] ?? 0));
  }

  const signalLine = emaSeries(macdLine, signalPeriod);
  const last = macdLine.length - 1;
  const signalLast = signalLine[last] ?? 0;

  return {
    macd: macdLine[last],
    signal: signalLast,
    histogram: macdLine[last] - signalLast,
  };
}

function emaSeries(values: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const out: number[] = [];
  let e = values[0];
  out.push(e);
  for (let i = 1; i < values.length; i++) {
    e = values[i] * k + e * (1 - k);
    out.push(e);
  }
  return out;
}

/**
 * Bollinger Bands (20-period default, 2 standard deviations).
 * Returns { upper, middle, lower } or null if insufficient data.
 */
export function bollingerBands(rows: Row[], period = 20, stdDev = 2): {
  upper: number;
  middle: number;
  lower: number;
} | null {
  if (rows.length < period) return null;
  const slice = rows.slice(-period);
  const closes = slice.map((r) => r[4]);
  const mean = closes.reduce((a, b) => a + b, 0) / period;
  const variance =
    closes.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / period;
  const deviation = Math.sqrt(variance);
  return {
    upper: mean + stdDev * deviation,
    middle: mean,
    lower: mean - stdDev * deviation,
  };
}

/**
 * All indicators at once for a symbol's price history.
 */
export function allIndicators(rows: Row[]) {
  return {
    rsi: rsi(rows),
    macd: macd(rows),
    bollinger: bollingerBands(rows),
    sma20: sma(rows, 20),
    sma50: sma(rows, 50),
    sma200: sma(rows, 200),
  };
}
