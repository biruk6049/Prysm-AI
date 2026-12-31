import { useEffect, useRef, useState } from "react";
import { preferences, type Preferences, type Settings } from "../../lib/settings/schema";

export function applyPreferences(p: Preferences) {
  const root = document.documentElement;
  root.lang = p.language;
  root.dataset.motion = p.reducedMotion ? "reduce" : "auto";
  root.dataset.choice = p.theme;
  root.dataset.theme = p.theme === "system"
    ? matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light" : p.theme;
  try { localStorage.setItem("prysm-theme", p.theme); } catch {}
  document.cookie = `prysm-theme=${p.theme}; path=/; max-age=31536000; SameSite=Lax`;
}

export function usePreferences(initial: Settings) {
  const [value, set] = useState(initial.preferences);
  const [status, report] = useState<"saved" | "saving" | "error" | "conflict" | "invalid">("saved");
  const [retry, attempt] = useState(0);
  const revision = useRef(initial.revision);
  const pending = useRef(Promise.resolve());
  const conflict = useRef(false);
  const dirty = useRef(false);
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => applyPreferences(value);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [value]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty.current) { event.preventDefault(); event.returnValue = true; }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  useEffect(() => {
    if (!dirty.current || conflict.current) return;
    let stale = false;
    const timer = setTimeout(() => {
      const parsed = preferences.safeParse(value);
      if (!parsed.success) { report("invalid"); return; }
      pending.current = pending.current.then(async () => {
        if (stale || conflict.current) return;
        try {
          const res = await fetch("/api/settings", {
            method: "PATCH", headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ revision: revision.current, preferences: parsed.data }),
            signal: AbortSignal.timeout(15000), keepalive: true,
          });
          if (res.status === 409) {
            conflict.current = true;
            report("conflict");
            return;
          }
          if (!res.ok) throw Error();
          revision.current = (await res.json()).revision;
          if (!stale) { dirty.current = false; report("saved"); }
        } catch { if (!stale) report("error"); }
      });
    }, 350);
    return () => { stale = true; clearTimeout(timer); };
  }, [value, retry]);
  function edit(patch: Partial<Preferences>) {
    if (conflict.current) return;
    dirty.current = true;
    set(v => ({ ...v, ...patch }));
    report("saving");
  }
  return { value, edit, status, retry: () => { report("saving"); attempt(n => n + 1); },
    discard: () => { dirty.current = false; location.reload(); } };
}
