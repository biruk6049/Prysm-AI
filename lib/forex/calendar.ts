import { nasdaqTime } from "../signal/hours";

// Published schedules reviewed 2026-12-31. Never project dates from recurrence rules.
export const sources = {
  CPI: "https://www.bls.gov/schedule/news_release/cpi.htm",
  NFP: "https://www.bls.gov/schedule/news_release/empsit.htm",
  FOMC: "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm",
};
const releases = [
  ["NFP", "US employment report (NFP)", "08:30", "01-08 02-05 03-05 04-02 05-07 06-04 07-02 08-06 09-03 10-08 11-05 12-03"],
  ["CPI", "US inflation (CPI)", "08:30", "01-13 02-11 03-10 04-13 05-12 06-10 07-14 08-11 09-14 10-14 11-10 12-10"],
  ["FOMC", "Federal Reserve rate decision", "14:00", "01-27 03-17 04-28 06-09 07-28 09-15 10-27 11-17"],
] as const;

export const events = releases.flatMap(([type, name, time, days]) =>
  days.split(" ").map(day => {
    const at = nasdaqTime(`2027-${day} ${time} ET`);
    if (at == null) throw Error("Invalid calendar date");
    return { name, type, at, url: sources[type] };
  })).sort((a, b) => a.at - b.at);

export const newsRisk = (now: number) =>
  events.find(e => Math.abs(e.at - now) <= 30 * 60000);

export function eventDescription(now: number) {
  const event = newsRisk(now) || events.find(e => e.at > now);
  return event ? `${event.name} · ${new Date(event.at).toISOString()}` : "No further events on file";
}
