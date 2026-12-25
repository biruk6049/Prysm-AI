import { useEffect, useId, useRef, useState } from "react";
import { Row, date, cash } from "../lib/market";

export function Spark({
  values,
  positive,
}: {
  values: number[];
  positive: boolean;
}) {
  const id = useId(),
    low = Math.min(...values),
    span = Math.max(...values) - low || 1;
  const d = values
    .map(
      (v, i) =>
        (i ? "L" : "M") +
        (1 + (i * 94) / (values.length - 1)) +
        "," +
        (28 - (24 * (v - low)) / span),
    )
    .join("");
  const color = positive ? "var(--lime)" : "var(--red)";
  return (
    <svg
      className="spark"
      viewBox="0 0 96 36"
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor={color} stopOpacity=".19" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={d + "L95 36H1Z"} fill={"url(#" + id + ")"} />
      {positive && (
        <path
          d={d}
          fill="none"
          stroke="var(--graph-edge)"
          strokeLinejoin="round"
          strokeWidth="2.8"
          vectorEffect="non-scaling-stroke"
        />
      )}
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeLinejoin="round"
        strokeLinecap="round"
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
function group(a: Row[], size: number): Row[] {
  const out: Row[] = [];
  for (let i = 0; i < a.length; i += size) {
    const b = a.slice(i, i + size);
    out.push([
      b.at(-1)![0],
      b[0][1],
      Math.max(...b.map((r) => r[2])),
      Math.min(...b.map((r) => r[3])),
      b.at(-1)![4],
      b.reduce((sum, r) => sum + r[5], 0),
    ]);
  }
  return out;
}
export function Chart({
  rows,
  candles,
  volume,
  brand = false,
}: {
  rows: Row[];
  candles: boolean;
  volume: boolean;
  brand?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null),
    id = useId();
  const [bounds, set] = useState([600, 250]),
    [hover, point] = useState<number | null>(null);
  useEffect(() => {
    const observer = new ResizeObserver(([{ contentRect: r }]) =>
      set([Math.max(170, r.width), Math.max(82, r.height)]),
    );
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  const [w, h] = bounds;
  const W = Math.max(w - (w < 450 ? 57 : 73), 100),
    H = h - 28,
    bottom = H - (volume ? 34 : 9);
  const a = candles ? group(rows, Math.ceil(rows.length / (W / 7))) : rows;
  const min = Math.min(...a.map((r) => r[candles ? 3 : 4])),
    max = Math.max(...a.map((r) => r[candles ? 2 : 4])),
    range = max - min || 1;
  const x = (i: number) =>
    candles ? ((i + 0.5) * W) / a.length : (i * W) / (a.length - 1);
  const y = (v: number) => 14 + ((max - v) / range) * (bottom - 18);
  const path = a
    .map((r, i) => (i ? "L" : "M") + x(i).toFixed(2) + " " + y(r[4]).toFixed(2))
    .join("");
  const last = a.at(-1)![4],
    isLime = brand || last >= a[0][4],
    color = isLime ? "var(--lime)" : "var(--red)";
  const step = range / 4,
    scale = 10 ** Math.floor(Math.log10(step));
  const unit = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10]
    .map((n) => n * scale)
    .find((n) => n >= step)!;
  const ticks = Array.from(
    { length: 7 },
    (_, i) => (Math.ceil(min / unit) + i - 1) * unit,
  ).filter((n) => y(n) > 4 && y(n) < bottom + 10);
  const xcount = Math.min(W < 350 ? 3 : W < 520 ? 5 : 6, a.length);
  const bars = group(a, Math.ceil(a.length / (W / 4))),
    volMax = Math.max(...bars.map((r) => r[5])) || 1;
  const active = hover === null ? null : Math.round(hover * (a.length - 1)),
    r = active === null ? null : a[active];
  const label = (v: number) =>
    v.toLocaleString("en-US", {
      maximumFractionDigits:
        unit < 0.001
          ? Math.min(14, 2 - Math.floor(Math.log10(unit)))
          : unit < 1
            ? 4
            : 2,
    });
  return (
    <div
      className="chart"
      ref={ref}
      tabIndex={0}
      role="group"
      aria-label="Price chart. Use arrow keys to inspect prices."
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          point(
            Math.min(
              1,
              Math.max(
                0,
                (hover ?? 1) +
                  (e.key === "ArrowLeft" ? -1 : 1) / (a.length - 1),
              ),
            ),
          );
        }
        if (e.key === "Escape") point(null);
      }}
      onBlur={() => point(null)}
      onPointerMove={(e) =>
        point(
          Math.min(
            1,
            Math.max(
              0,
              (e.clientX - e.currentTarget.getBoundingClientRect().left) / W,
            ),
          ),
        )
      }
      onPointerLeave={() => point(null)}
    >
      <svg width="100%" height="100%">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor={color} stopOpacity=".25" />
            <stop offset="1" stopColor={color} stopOpacity=".005" />
          </linearGradient>
        </defs>
        {ticks.map((n) => (
          <g key={n}>
            <path
              d={"M0 " + y(n) + "H" + W}
              stroke="#ffffff1a"
              strokeDasharray="4 4"
            />
            {Math.abs(y(last) - y(n)) > 18 && (
              <text x={w - 1} y={y(n) + 4} textAnchor="end">
                {label(n)}
              </text>
            )}
          </g>
        ))}
        {Array.from({ length: xcount }, (_, i) => {
          const f = i / (xcount - 1),
            d = a[Math.round(f * (a.length - 1))][0];
          return (
            <text
              key={i}
              x={W * f}
              y={h - 3}
              textAnchor={i === 0 ? "start" : "middle"}
            >
              {Date.parse(rows.at(-1)![0].slice(0, 10)) -
                Date.parse(rows[0][0].slice(0, 10)) >
              300 * 86400000
                ? date(d, false).split(" ")[0] + " ’" + d.slice(2, 4)
                : date(d, false)}
            </text>
          );
        })}
        {!candles ? (
          <>
            <path d={path + "V" + H + "H0Z"} fill={"url(#" + id + ")"} />
            {isLime && (
              <path
                d={path}
                stroke="var(--graph-edge)"
                strokeWidth="3.5"
                strokeLinejoin="round"
                fill="none"
              />
            )}
            <path
              d={path}
              stroke={color}
              strokeWidth="2"
              strokeLinejoin="round"
              fill="none"
            />
          </>
        ) : (
          a.map(([, o, hi, lo, c], i) => {
            const col = c >= o ? "var(--lime)" : "var(--red)",
              width = (W / a.length) * 0.69;
            return (
              <g key={i}>
                <path
                  d={"M" + x(i) + " " + y(hi) + "V" + y(lo)}
                  stroke={c >= o ? "var(--accent-text)" : col}
                />
                <rect
                  x={x(i) - width / 2}
                  y={y(Math.max(o, c))}
                  width={width}
                  height={Math.max(1, Math.abs(y(c) - y(o)))}
                  stroke={c >= o ? "var(--graph-edge)" : "none"}
                  strokeWidth={0.8}
                  fill={col}
                />
              </g>
            );
          })
        )}
        {volume &&
          [true, false].map((gain) => {
            const width = Math.min(8, (W / bars.length) * 0.7).toFixed(2);
            const d = bars
              .map((b, i) => {
                if (b[4] >= b[1] !== gain) return "";
                const ht = ((b[5] / volMax) * 38).toFixed(2);
                return (
                  "M" +
                  ((i * W) / bars.length).toFixed(2) +
                  " " +
                  H +
                  "v-" +
                  ht +
                  "h" +
                  width +
                  "v" +
                  ht +
                  "Z"
                );
              })
              .join("");
            return (
              <path
                key={String(gain)}
                d={d}
                fill={gain ? "var(--graph-volume)" : "#8a94a36b"}
              />
            );
          })}
        <path
          d={"M0 " + y(last) + "H" + (W + 4)}
          stroke={isLime ? "var(--accent-text)" : color}
          opacity=".5"
          strokeDasharray="4 4"
        />
        {!candles && (
          <>
            <circle cx={W} cy={y(last)} r="9" fill={color} opacity=".18" />
            <circle
              cx={W}
              cy={y(last)}
              r="4"
              fill={color}
              stroke={isLime ? "var(--graph-edge)" : "none"}
            />
          </>
        )}
        <rect
          x={W + 6}
          y={y(last) - 10}
          width={w - W - 6}
          height="20"
          rx="4"
          fill={color}
        />
        <text
          className={isLime ? "lime-label" : "loss-label"}
          style={{
            fill: "#0b0f14",
            fontWeight: 700,
            fontSize: w < 450 ? 10 : 11,
          }}
          x={(W + w) / 2 + 3}
          y={y(last) + 4}
          textAnchor="middle"
        >
          {label(last > 10000 ? Math.round(last) : last)}
        </text>
        {r && active !== null && (
          <>
            <path
              d={"M" + x(active) + " 0V" + H}
              stroke="var(--graph-rule)"
              strokeDasharray="4 3"
            />
            <circle
              cx={x(active)}
              cy={y(r[4])}
              r="4"
              stroke={color}
              strokeWidth={2}
              fill="#0b0f14"
            />
          </>
        )}
      </svg>
      {r && active !== null && (
        <div
          className="tooltip"
          role="status"
          style={{
            left: Math.min(
              w - 180,
              Math.max(0, x(active) + (x(active) > W / 2 ? -179 : 14)),
            ),
          }}
        >
          <small>
            {date(r[0])} {r[0].slice(11)}
          </small>
          <strong>{cash(r[4])}</strong>
          {candles && (
            <small>
              Open {cash(r[1])}
              <br />
              High {cash(r[2])}
              <br />
              Low {cash(r[3])}
            </small>
          )}
          {volume && (
            <small>Vol {Math.round(r[5]).toLocaleString("en-US")}</small>
          )}
        </div>
      )}
    </div>
  );
}
