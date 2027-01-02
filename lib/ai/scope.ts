import type { Instrument } from "../directory";
import { assets, crypto, names } from "../market";
import { currencies, extractPairs, pairs } from "../forex/pairs";

// Keep a broad scan bounded even on installations with a large exchange directory.
const groups = [
  { match: /\b(?:crypto(?:currenc(?:y|ies))?|coins?|altcoins?)\b/i, symbols: assets.filter(crypto) },
  { match: /\b(?:stocks?|equities|shares?)\b/i, symbols: assets.filter(s => !crypto(s)) },
  { match: /\b(?:forex|fx|currencies|currency pairs?)\b/i, symbols: pairs.filter(s => !s.startsWith("X")) },
  { match: /\bmetals?\b/i, symbols: pairs.filter(s => s.startsWith("X")) },
];
const core = groups.flatMap(g => g.symbols);
const reserved = /^(?:TP|SL|ATR|RSI|MACD|SMA|EMA|OHLC|USD|UTC|US|IT|AI|FOR|TODAY|NOW|WHAT|IS|THE|ARE|FROM|BY|AS|IN|ON|TO|AT|OF|NET|ETF|OR|AND|VS|FX|FOREX|ALL|BUY|SELL|HOLD|WAIT|BEST|TOP|NEXT|DAY|ANY|UP|OUT|GO|BE|DO|CAN|HOW|WHY|WHEN|MY|NEW|OPEN|SO|HIGH|LOW|LONG|SHORT|RISK|GOLD|SILVER)$/;

export function marketScope(
  q: string, list: ReadonlyMap<string, Instrument>, chosen?: unknown, previous?: unknown,
) {
  const named = new Set<string>(extractPairs(q));
  for (const s of assets) {
    if (new RegExp(`\\b(${s}|${names[s]})\\b`, "i").test(q)) named.add(s);
  }
  if (/\bgoogle\b/i.test(q)) named.add("GOOGL");
  for (const token of q.match(/\$?[A-Za-z][A-Za-z0-9]*(?:[.-][A-Za-z0-9]+)*\b/g) ?? []) {
    const key = token.replace(/^\$/, "").toUpperCase();
    if (token === key && (reserved.test(key) || Object.hasOwn(currencies, key))) continue;
    if (token !== key && !token.startsWith("$")) continue;
    if (pairs.some(pair => pair.replace("/", "") === key)) continue;
    const id = chosen === key + ".US" || chosen === key + "-USD" ? chosen
      : list.get(key)?.symbol ?? list.get(key + "-USD")?.symbol;
    if (id && list.has(id) && !(id.endsWith("-USD") && named.has(id.slice(0, -4)))) named.add(id);
  }
  const all = /\b(?:all markets?|every market|market[- ]wide|across markets?|full scan|market overview)\b/i.test(q);
  const requested = groups.filter(g => g.match.test(q));
  const symbols = [...named];
  if (all) symbols.push(...core);
  else if (!named.size || /\b(?:vs|versus|compare|against|and|with)\b/i.test(q)) {
    for (const group of requested) {
      if (!group.symbols.some(s => named.has(s))) symbols.push(...group.symbols);
    }
  }
  if (!symbols.length && Array.isArray(previous) &&
    /\b(?:it|its|them|these|those|both|that|they|their|which one|why|explain more|what about|what if|stop loss|take profit|the risks?|the downside|the target)\b/i.test(q)) {
    symbols.push(...previous.slice(0, 40).filter(s => typeof s === "string" && list.has(s)));
  }
  if (!symbols.length && typeof chosen === "string" && list.has(chosen)) symbols.push(chosen);
  if (!symbols.length) symbols.push(...core);
  return [...new Set(symbols)].filter(s => list.has(s));
}
