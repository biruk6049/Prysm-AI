import { assets } from "../lib/market";
const logos: Record<string, string> = {
  AAPL: "apple",
  NVDA: "nvidia",
  TSLA: "tesla",
  AMZN: "amazon",
  GOOGL: "google",
  NFLX: "netflix",
};
export function Coin({ s }: { s: string }) {
  if (!assets.includes(s))
    return <span className="r3mono">{s.slice(0, 2)}</span>;
  return (
    <span className={"coin " + s}>
      <img
        alt=""
        width="34"
        height="34"
        src={"/icons/" + (logos[s] || s.toLowerCase()) + ".svg"}
      />
    </span>
  );
}
