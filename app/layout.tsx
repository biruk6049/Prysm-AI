import "./globals.css";
import "./phase.css";
import "./round3.css";
import "./round4.css";
import "./members.css";
import "./subscriptions.css";
import "./signals.css";
import "./workspace.css";
import { headers } from "next/headers";
export const metadata = {
  title: "Prysm — Market workspace",
  description:
    "Explore live quotes and historical markets and keep a research notebook.",
  icons: { icon: "/mark.svg" },
};
export default async function Layout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link
          rel="preload"
          href="/fonts/sora.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/inter.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link rel="manifest" href="/manifest.json" />
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html:
              "(()=>{let c;try{c=localStorage.getItem('prysm-theme')||document.cookie.match(/prysm-theme=(dark|light|system)/)?.[1]}catch{}let h=document.documentElement;h.dataset.choice=c||'system';h.dataset.theme=c==='light'||c==='dark'?c:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'})()",
          }}
        />
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html:
              "(()=>{if('serviceWorker'in navigator){navigator.serviceWorker.register('/sw.js').catch(()=>{})}})()",
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
