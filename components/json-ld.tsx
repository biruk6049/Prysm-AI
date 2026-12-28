"use client";
import { useEffect } from "react";

type JsonLdProps = {
  data: Record<string, unknown>;
};

export function JsonLd({ data }: JsonLdProps) {
  useEffect(() => {
    const existing = document.querySelector('script[type="application/ld+json"][data-prysm]');
    if (existing) existing.remove();

    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.setAttribute("data-prysm", "true");
    script.textContent = JSON.stringify({
      "@context": "https://schema.org",
      ...data,
    });
    document.head.appendChild(script);

    return () => {
      script.remove();
    };
  }, [data]);

  return null;
}
