"use client";
import { useEffect, useRef, useState } from "react";
import type { Row } from "../../lib/market";
import { fxPrice, type ReferencePoint } from "../../lib/forex/pairs";

export function ForexChart({ symbol, rows, reference, candles, days }: {
  symbol: string; rows?: Row[]; reference?: ReferencePoint[]; candles: boolean; days: number;
}) {
  const node = useRef<HTMLDivElement>(null);
  const [failed, fail] = useState(false);
  const [retry, reload] = useState(0);
  useEffect(() => {
    const host = node.current;
    if (!host) return;
    let disposed = false;
    let cleanup: (() => void) | undefined;
    import("lightweight-charts").then(({ createChart, LineSeries, CandlestickSeries, ColorType }) => {
      if (disposed) return;
      const chart = createChart(host, {
        autoSize: true, layout: { background: { type: ColorType.Solid, color: "transparent" } },
        localization: { priceFormatter: (p: number) => fxPrice(symbol, p) },
        rightPriceScale: { borderVisible: false }, timeScale: { borderVisible: false },
      });
      const line = !candles || reference ? chart.addSeries(LineSeries, { lineWidth: 2 }) : null;
      const bars = line ? null : chart.addSeries(CandlestickSeries, { borderVisible: false });
      const theme = () => {
        const style = getComputedStyle(host);
        const varOf = (name: string) => style.getPropertyValue("--" + name).trim();
        const color = varOf("line"), upColor = varOf("buy"), downColor = varOf("sell");
        chart.applyOptions({
          layout: { textColor: varOf("steel"), fontFamily: "Mono, monospace" },
          grid: { vertLines: { color }, horzLines: { color } },
        });
        line?.applyOptions({ color: upColor });
        bars?.applyOptions({ upColor, downColor, wickUpColor: upColor, wickDownColor: downColor });
      };
      const observer = new MutationObserver(theme);
      cleanup = () => { observer.disconnect(); chart.remove(); };
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      theme();
      if (reference) line?.setData(reference.slice(-days).map(p => ({ time: p.date, value: p.rate })));
      else if (rows) {
        line?.setData(rows.slice(-days).map(r => ({ time: r[0].slice(0, 10), value: r[4] })));
        bars?.setData(rows.slice(-days).map(([t, open, high, low, close]) =>
          ({ time: t.slice(0, 10), open, high, low, close })));
      }
      chart.timeScale().fitContent();
    }).catch(() => { if (!disposed) fail(true); });
    return () => { disposed = true; cleanup?.(); };
  }, [symbol, rows, reference, candles, days, retry]);
  return (
    <>
      <div ref={node} role="img" aria-label={`${symbol} daily ${reference ? "reference rates" : "prices"}`}
        style={{ height: failed ? 0 : 320, width: "100%", overflow: "hidden" }} />
      {failed && <button onClick={() => { fail(false); reload(n => n + 1); }}>Chart unavailable · Retry</button>}
    </>
  );
}
