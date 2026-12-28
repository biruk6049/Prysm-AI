"use client";
import { useState, useRef } from "react";
import { Copy, Check } from "lucide-react";
export function CopyValue({
  label,
  value,
  template = false,
}: {
  label: string;
  value: string;
  template?: boolean;
}) {
  const [text, set] = useState("Copy"),
    ref = useRef<HTMLElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      set("Copied");
    } catch {
      const selection = window.getSelection();
      if (ref.current && selection) {
        const range = document.createRange();
        range.selectNodeContents(ref.current);
        selection.removeAllRanges();
        selection.addRange(range);
        set("Selected · copy manually");
      } else set("Select and copy manually");
    }
    setTimeout(() => set("Copy"), 3000);
  }
  return (
    <div className={"setupValue" + (template ? " templateValue" : "")}>
      <div className="row between">
        <span>{label}</span>
        <button
          type="button"
          className="row"
          onClick={copy}
          aria-label={"Copy " + label}
        >
          {text === "Copied" ? <Check size={15} /> : <Copy size={15} />}
          <span aria-live="polite">{text}</span>
        </button>
      </div>
      <code ref={ref}>{value}</code>
    </div>
  );
}
