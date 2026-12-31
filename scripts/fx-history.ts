// Optional, offline-friendly seed for the rolling 180-day chart. Never used as a live quote.
import { writeFile } from "node:fs/promises";
import { dailyRates, dayMs, isoDay } from "../lib/forex/daily";

async function generate() {
  const latest = await dailyRates("latest");
  const rows = [latest];
  let offset = 1;
  await Promise.all(Array.from({ length: 5 }, async () => {
    while (offset < 180) {
      const day = isoDay(Date.parse(latest.date) - offset++ * dayMs);
      try { rows.push(await dailyRates(day)); }
      catch { console.warn("No observation for", day); }
    }
  }));
  if (rows.length < 170) throw Error("Incomplete history");
  rows.sort((a, b) => a.date.localeCompare(b.date));
  await writeFile("lib/forex/history.json", "[\n" + rows.map(r => JSON.stringify(r)).join(",\n") + "\n]\n");
  console.log(rows.length, "observations through", latest.date);
}
void generate();
