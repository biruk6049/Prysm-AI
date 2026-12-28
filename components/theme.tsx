"use client";
import { useState, useEffect, useRef } from "react";
import { Sun, Moon, Monitor, Check } from "lucide-react";
const choices = { system: Monitor, dark: Moon, light: Sun };
export function Theme() {
  const [mode, set] = useState("system"),
    [open, show] = useState(false),
    root = useRef<HTMLDivElement>(null);
  function apply(value: string) {
    const html = document.documentElement;
    html.dataset.theme =
      value === "system"
        ? matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light"
        : value;
    html.dataset.choice = value;
    set(value);
  }
  useEffect(() => {
    const os = matchMedia("(prefers-color-scheme: dark)");
    const sync = () =>
      apply(document.documentElement.dataset.choice || "system");
    function outside(e: Event) {
      if (!root.current?.contains(e.target as Node)) show(false);
    }
    sync();
    os.addEventListener("change", sync);
    document.addEventListener("pointerdown", outside);
    return () => {
      os.removeEventListener("change", sync);
      document.removeEventListener("pointerdown", outside);
    };
  }, []);
  const I = choices[mode as keyof typeof choices] || Monitor;
  return (
    <div
      className="themebox"
      ref={root}
      onKeyDown={(e) => {
        if (e.key === "Escape") show(false);
      }}
    >
      <button
        aria-label="Appearance"
        aria-expanded={open}
        title="Appearance"
        className="icon"
        onClick={() => show(!open)}
      >
        <I />
      </button>
      {open && (
        <div className="flyout">
          {Object.entries(choices).map(([v, Icon]) => (
            <button
              key={v}
              onClick={() => {
                apply(v);
                try {
                  localStorage.setItem("prysm-theme", v);
                } catch {}
                document.cookie =
                  "prysm-theme=" +
                  v +
                  "; path=/; max-age=31536000; SameSite=Lax";
                show(false);
              }}
            >
              <Icon size={16} />
              {v[0].toUpperCase() + v.slice(1)}
              {mode === v && <Check size={15} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
export function Brand() {
  return (
    <a className="row wordmark" href="/">
      <img src="/mark.svg" width="29" height="31" alt="" />
      prysm
    </a>
  );
}
