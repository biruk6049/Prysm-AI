"use client";
import { createContext, useContext } from "react";
import { TriangleAlert } from "lucide-react";

export const ForexRiskProfile = createContext<{
  accepted: boolean; acknowledge?: () => void;
}>({ accepted: false });

export function ForexRisk({ firstOnly = false }: { firstOnly?: boolean }) {
  const { accepted, acknowledge } = useContext(ForexRiskProfile);
  if (firstOnly && accepted) return null;
  return (
    <div role="note" className="fxWarning">
      <b><TriangleAlert size={17} aria-hidden /> Leveraged trading risk</b>
      <p>Leverage magnifies losses. Gaps and slippage can push losses beyond your stop
        or initial deposit. Educational analysis. Not financial advice.</p>
      {!accepted && acknowledge && (
        <label><input type="checkbox" checked={false} onChange={acknowledge} /> I understand the risks of leveraged Forex trading.</label>
      )}
    </div>
  );
}
