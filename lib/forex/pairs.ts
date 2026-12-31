export const pairs = [
  "EUR/USD", "GBP/USD", "USD/JPY", "USD/CHF", "AUD/USD", "USD/CAD", "NZD/USD",
  "EUR/GBP", "EUR/JPY", "GBP/JPY", "AUD/JPY", "EUR/CHF", "XAU/USD", "XAG/USD",
] as const;
export type Pair = (typeof pairs)[number];
export const currencies: Record<string, string> = {
  EUR: "Euro", GBP: "British pound", USD: "US dollar", JPY: "Japanese yen",
  CHF: "Swiss franc", AUD: "Australian dollar", CAD: "Canadian dollar",
  NZD: "New Zealand dollar", XAU: "Gold", XAG: "Silver",
};
export function isForex(value: string): value is Pair {
  return pairs.some(p => p === value);
}
export function pairName(symbol: string) {
  return symbol.split("/").map(c => currencies[c]).join(" / ");
}
export function marketSlug(symbol: string) {
  return isForex(symbol) ? symbol.replace("/", "-") : symbol;
}
export function pairFromSlug(slug: string) {
  return pairs.find(p => marketSlug(p) === slug.toUpperCase()) || slug;
}
export function extractPairs(text: string) {
  return pairs.filter(p => new RegExp(`\\b${p.replace("/", "[ /-]?")}\\b`, "i").test(text)
    || (p === "XAU/USD" && /\bgold\b/i.test(text))
    || (p === "XAG/USD" && /\bsilver\b/i.test(text)));
}
export function fxPrice(symbol: string, value: number) {
  return value.toFixed(symbol.startsWith("XAU") ? 2 :
    symbol.startsWith("XAG") || symbol.endsWith("JPY") ? 3 : 5);
}
export type ReferencePoint = { date: string; rate: number };
