import { Moon, Sun } from "lucide-react";
import { notFound } from "next/navigation";
import { SignalBadge } from "../../../components/signal/signal-badge";
import styles from "./preview.module.css";

export const metadata = { title: "Signal badges · Prysm", robots: { index: false } };

export default function SignalPreview() {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <main className={styles.preview}>
      <header>
        <img alt="Prysm" src="/mark.svg" width="32" height="34" />
        <h1>Signal badges</h1>
        <span>Development</span>
      </header>
      {(["dark", "light"] as const).map((theme) => (
        <section key={theme} data-theme={theme} aria-labelledby={theme}>
          <h2 id={theme}>
            {theme === "dark" ? <Moon aria-hidden /> : <Sun aria-hidden />}
            {theme === "dark" ? "Dark" : "Light"}
          </h2>
          {(["sm", "lg", "xl"] as const).map((size) => (
            <div key={size} className={styles.row}>
              <h3>{size}</h3>
              {(["BUY", "SELL", "HOLD", "WAIT"] as const).map((action) => (
                <SignalBadge key={action} action={action} size={size} />
              ))}
            </div>
          ))}
        </section>
      ))}
    </main>
  );
}
