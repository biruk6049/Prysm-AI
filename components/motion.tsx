"use client";
import { useEffect, useRef, useState } from "react";
import { Scale, ArrowUpRight, ArrowDownRight, ShieldCheck } from "lucide-react";

function motionOK() {
  return !matchMedia("(prefers-reduced-motion: reduce)").matches;
}
export function HeroLight() {
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const el = svg.current!,
      hero = el.closest(".r3hero") as HTMLElement,
      home = el.closest(".r3home") as HTMLElement;
    const container = hero.querySelector<HTMLElement>(".r3frame")!,
      logo = home.querySelector<HTMLAnchorElement>(".r3nav .wordmark")!;
    const mouse = matchMedia("(pointer:fine) and (min-width:800px)");
    let frame = 0,
      reset = 0;
    function pointer(e: PointerEvent) {
      if (!mouse.matches || !motionOK() || document.hidden) return;
      const target = (e.target as HTMLElement).closest<HTMLElement>(
        ".r3bento a",
      );
      if (target) {
        const r = target.getBoundingClientRect();
        target.style.setProperty("--x", e.clientX - r.left + "px");
        target.style.setProperty("--y", e.clientY - r.top + "px");
      }
      if (hero.contains(e.target as Node)) {
        const rect = el.getBoundingClientRect();
        el.style.setProperty(
          "--tilt",
          Math.min(
            4,
            Math.max(-4, ((e.clientY - rect.top) / rect.height - 0.57) * 8),
          ) + "deg",
        );
      }
    }
    function scroll() {
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          if (document.hidden || !motionOK()) return;
          const y = hero.getBoundingClientRect();
          if (y.bottom >= 0)
            container.style.setProperty(
              "--float-y",
              Math.max(-6, Math.min(6, -y.top * 0.023)) + "px",
            );
        });
    }
    function shine(e: MouseEvent) {
      if (!motionOK() || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: "smooth" });
      logo.classList.add("shining");
      clearTimeout(reset);
      reset = window.setTimeout(() => logo.classList.remove("shining"), 1000);
    }
    function visible() {
      home.classList.toggle("r4paused", document.hidden);
    }
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("r4entered");
            io.unobserve(entry.target);
          }
        }),
      { rootMargin: "0px 0px 20px" },
    );
    home
      .querySelectorAll(".r3sections>section,.r3providers")
      .forEach((section) => io.observe(section));
    window.addEventListener("scroll", scroll, { passive: true });
    home.addEventListener("pointermove", pointer);
    logo.addEventListener("click", shine);
    document.addEventListener("visibilitychange", visible);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(reset);
      io.disconnect();
      home.removeEventListener("pointermove", pointer);
      window.removeEventListener("scroll", scroll);
      logo.removeEventListener("click", shine);
      document.removeEventListener("visibilitychange", visible);
    };
  }, []);
  return (
    <svg
      className="r4beam"
      ref={svg}
      viewBox="0 0 1600 520"
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <linearGradient id="light-ray">
          <stop stopColor="var(--accent)" />
          <stop offset=".22" stopColor="var(--accent)" stopOpacity=".1" />
          <stop offset=".50" stopColor="var(--accent)" stopOpacity=".015" />
          <stop offset=".77" stopColor="var(--accent)" stopOpacity=".25" />
          <stop offset="1" stopColor="var(--accent)" />
        </linearGradient>
        <linearGradient id="light-ray2">
          <stop stopColor="var(--bone)" stopOpacity=".78" />
          <stop offset=".22" stopColor="var(--bone)" stopOpacity="0" />
          <stop offset=".72" stopColor="var(--bone)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--bone)" stopOpacity=".85" />
        </linearGradient>
        <radialGradient id="light-aura">
          <stop stopColor="var(--accent)" stopOpacity=".44" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="light-hit">
          <stop stopColor="white" />
          <stop offset=".14" stopColor="var(--accent)" stopOpacity=".86" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g className="r4beamMove" fill="none">
        <ellipse cx="172" cy="307" rx="225" ry="137" fill="url(#light-aura)" />
        <ellipse cx="1452" cy="287" rx="331" ry="174" fill="url(#light-aura)" />
        <path
          d="M-120 319 L170 307"
          stroke="var(--accent)"
          strokeWidth="6"
          opacity=".18"
        />
        <path d="M-120 319 L170 307" stroke="var(--accent)" strokeWidth="2" />
        <path
          d="M182 307 Q600 120 1600 72 L1700 124 Q700 120 182 307"
          fill="url(#light-ray)"
          opacity=".12"
        />
        {Array.from({ length: 9 }, (_, i) => (
          <g
            key={i}
            strokeWidth={i ? 0.7 : 1.85}
            opacity={i ? 0.18 + i * 0.018 : 0.9}
          >
            <path
              stroke="url(#light-ray)"
              d={`M182 307 C460 ${213 + i * 3} 1150 ${320 - i * 10} 1700 ${4 + i * 9}`}
            />
            <path
              stroke="url(#light-ray2)"
              d={`M182 307 C490 ${298 + i * 5} 1000 ${360 - i * 9} 1710 ${218 + i * 7}`}
            />
            <path
              stroke="url(#light-ray)"
              d={`M182 307 C610 ${510 - i * 7} 1030 ${230 + i * 11} 1720 ${455 - i * 8}`}
            />
          </g>
        ))}
        <circle cx="195" cy="307" r="42" fill="url(#light-hit)" />
        <circle cx="195" cy="307" r="4" fill="white" />
      </g>
      <g transform="translate(148 290) scale(1.18)" className="r4rayMark">
        <rect
          x="-12"
          y="-12"
          width="62"
          height="64"
          rx="14"
          fill="var(--base)"
          fillOpacity=".82"
          stroke="var(--bone)"
          strokeOpacity=".22"
        />
        <path fill="var(--bone)" d="M0 0H10V40H0Z" />
        <path fill="var(--accent)" d="M15 0H28L38 12 28 24H15Z" />
        <path fill="#8fb81a" d="M15 24L38 12 28 24Z" />
      </g>
      {
        <g className="r4snow">
          {Array.from({ length: 24 }, (_, i) => (
            <circle
              key={i}
              cx={(i * 197 + 19) % 1597}
              cy={(i * 89 + 52) % 430}
              r={i % 4 === 1 ? 1.8 : 1}
              fill={i % 3 ? "var(--bone)" : "var(--accent)"}
              opacity={i % 4 === 1 ? 0.56 : 0.28}
            />
          ))}
        </g>
      }
    </svg>
  );
}
export function Count({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !value || !motionOK()) return;
    let id = 0;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      let start = 0;
      function draw(t: number) {
        start ||= t;
        const u = Math.min(1, (t - start) / 760);
        el!.textContent = Math.round(value * (1 - (1 - u) ** 3)).toLocaleString(
          "en-US",
        );
        if (u < 1) id = requestAnimationFrame(draw);
      }
      id = requestAnimationFrame(draw);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(id);
    };
  }, [value]);
  return <span ref={ref}>{value.toLocaleString("en-US")}</span>;
}
const rays = [
  [
    ArrowUpRight,
    "Bull",
    "What supports the observation?",
    "Compare the latest quote with the start of the selected period.",
  ],
  [
    ArrowDownRight,
    "Bear",
    "Which facts point the other way?",
    "Check whether a different time window changes the picture.",
  ],
  [
    ShieldCheck,
    "Risk",
    "What could be missing?",
    "A delayed price or an incomplete session can distort a comparison.",
  ],
  [
    Scale,
    "Judge",
    "Weigh the evidence.",
    "Check the source, the timestamp and both sides before drawing a conclusion.",
  ],
] as const;
export function Story() {
  const root = useRef<HTMLDivElement>(null),
    [active, pick] = useState(0);
  useEffect(() => {
    const el = root.current!;
    let frame = 0;
    function scroll() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (
          !motionOK() ||
          document.hidden ||
          !matchMedia("(min-width:900px) and (min-height:670px)").matches
        )
          return;
        const rect = el.getBoundingClientRect(),
          distance = rect.height - window.innerHeight;
        if (distance < 120) return;
        const t = Math.min(1, Math.max(0, -rect.top / distance));
        pick(Math.min(3, Math.floor(t * 4)));
        el.style.setProperty("--progress", String(t));
      });
    }
    scroll();
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("resize", scroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("resize", scroll);
    };
  }, []);
  return (
    <div ref={root} className="r4story">
      <div className="r3split">
        <div className="brandStage">
          <img
            className="prysmMark"
            src="/mark.svg"
            alt="Prysm"
            width={152}
            height={160}
          />
          <div className="r4sheaf" aria-hidden>
            {[0, 1, 2].map((n) => (
              <i key={n} />
            ))}
          </div>
        </div>
        <div className="r4storybody">
          <div className="r3kicker">PRISM VIEW</div>
          <h2>One idea, three rays.</h2>
          {rays.map(([I, name, text, detail], i) => (
            <button
              key={name}
              aria-pressed={i === active}
              className="r4ray"
              onClick={() => {
                pick(i);
                const el = root.current!,
                  distance = el.offsetHeight - window.innerHeight;
                if (
                  distance > 120 &&
                  motionOK() &&
                  matchMedia("(min-width:900px) and (min-height:670px)").matches
                )
                  window.scrollTo({
                    top:
                      window.scrollY +
                      el.getBoundingClientRect().top +
                      (distance * (i + 0.5)) / 4,
                  });
              }}
            >
              <I size={17} />
              <b>{name}</b>
              <span>{text}</span>
              <small>{detail}</small>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
