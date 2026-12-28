export function supportedNumbers(text: string, facts: string) {
  const numbers = (s: string): string[] =>
    s.replace(/,(?=\d{3})/g, "").match(/[-+]?\$?\d+(?:\.\d+)?%?/g) || [];
  const known = numbers(facts);
  return numbers(text).every((token) => {
    const value = (n: string) => Number(n.replace(/[%$]/g, ""));
    const places = token.split(".")[1]?.replace("%", "").length || 0;
    return known.some(
      (n) =>
        n.endsWith("%") === token.endsWith("%") &&
        (!token.includes("$") || n.includes("$")) &&
        Number(value(n).toFixed(places)) === value(token),
    );
  });
}
