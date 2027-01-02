import { eastern, stockClose } from "../signal/hours";
import { z } from "../validation";
import { cached, download } from "./provider";
import { iso } from "./setup";

// Government search results include fuzzy matches and related companies. Only
// display direct name matches, keeping the name on the actual filing visible.
const legal: Record<string, string> = {
  META: "Meta Platforms", AMD: "Advanced Micro Devices", AMZN: "Amazon.com",
};
const normalize = (name: string) => name.toUpperCase().replace(/[.,]/g, "")
  .replace(/\s+/g, " ").trim().replace(/ (INC|INCORPORATED|CORP|CORPORATION|LTD|LLC|PLC)$/, "");
const amount = z.union([z.number(), z.string().regex(/^-?\d+(\.\d+)?$/).transform(Number)]).pipe(z.number()).nullish();
const award = z.object({
  "Recipient Name": z.string(), "Start Date": z.iso.date(), "Award Amount": amount,
  "Awarding Agency": z.string(), "Award ID": z.string(), generated_internal_id: z.string().regex(/^[\w.-]+$/),
});
const filing = z.object({
  client: z.object({name:z.string()}), registrant: z.object({name:z.string()}),
  dt_posted: z.string().transform(v => v.slice(0,10)).pipe(z.iso.date()),
  filing_type_display: z.string(), filing_uuid: z.uuid(), expenses: amount, income: amount,
});

function matching<T>(body: unknown, schema: z.ZodType<T>, name: string, company: (r:T) => string) {
  const rows = z.object({ results: z.array(z.unknown()) }).parse(body).results;
  const valid = rows.flatMap(r => {
    const row = schema.safeParse(r);
    return row.success ? [row.data] : [];
  });
  if (rows.length && !valid.length) throw Error("Unrecognized records");
  return valid.filter(r => normalize(company(r)) === normalize(name)).slice(0, 8);
}

async function contracts(name: string, now: number) {
  const response = await fetch("https://api.usaspending.gov/api/v2/search/spending_by_award/", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(9500),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      filters: { time_period: [{start_date:iso(now - 730 * 86400000), end_date:iso(now)}],
        award_type_codes: ["A","B","C","D"], recipient_search_text: [name] },
      fields: Object.keys(award.shape), page: 1, limit: 50, sort: "Start Date", order: "desc",
    }),
  });
  if (!response.ok) throw Error("USAspending unavailable");
  return matching(await response.json(), award, name, r => r["Recipient Name"]);
}

async function lobbying(name: string) {
  const query = new URLSearchParams({ client_name:name, ordering:"-dt_posted", page_size:"20" });
  const body = await download(`https://lda.gov/api/v1/filings/?${query}`);
  return matching(JSON.parse(body.toString()), filing, name, r => r.client.name);
}

export function volumeFile(text: string, day: string) {
  const rows = new Map<string, {short:number; total:number}>();
  for (const line of text.split("\n")) {
    const [d, symbol, short, , total] = line.split("|");
    if (d !== day || !symbol || !short || !total) continue;
    const s = Number(short), t = Number(total);
    if (Number.isFinite(t) && s >= 0 && s <= t && t > 0) rows.set(symbol, { short:s, total:t });
  }
  if (!rows.size) throw Error("No volume data");
  return rows;
}

async function shortVolume(symbol: string, now: number) {
  const {date, minutes} = eastern(now);
  const dates: string[] = [];
  for (let d = minutes >= 1080 ? date : date - 86400000; dates.length < 3; d -= 86400000)
    if (stockClose(d)) dates.push(iso(d));
  const series = await Promise.all(dates.map(async day => {
    const id = day.replaceAll("-", "");
    const url = `https://cdn.finra.org/equity/regsho/daily/CNMSshvol${id}.txt`;
    const values = await cached(`finra:${id}`, 3600, async () => volumeFile((await download(url)).toString(), id))
      .catch(() => null);
    return { day, url, available: !!values, value: values?.get(symbol.replace(/\.US$/, "")) };
  }));
  return series;
}

export async function publicRecords(symbol: string, company: string) {
  const name = legal[symbol] ?? company;
  const now = Date.now();
  const [awards, reports, volumes] = await Promise.all([
    cached(`awards:${symbol}`, 3600, () => contracts(name, now)).catch(() => null),
    cached(`lda:${symbol}`, 3600, () => lobbying(name)).catch(() => null),
    shortVolume(symbol, now),
  ]);
  return { name, awards, reports, volumes };
}
export type Records = Awaited<ReturnType<typeof publicRecords>>;

// Keep external text out of the model. Send only validated dates and numbers.
export function recordFacts(data: Records) {
  const volumes = data.volumes.flatMap(({day,value}) => value
    ? [`${day}: ${(value.short / value.total * 100).toFixed(1)}%`] : []);
  const awards = data.awards?.slice(0,3).map(a =>
    `start ${a["Start Date"]}: ${a["Award Amount"] ?? "undisclosed"}`);
  const reports = data.reports?.slice(0,3).map(r =>
    `${r.dt_posted}: ${r.expenses != null ? `expenses ${r.expenses}` : r.income != null ? `registrant income ${r.income}` : "no amount"}`);
  return [
    `FINRA short share of off-exchange volume (distinct from short interest): ${volumes.join(", ") || "unavailable"}.`,
    `USAspending contract examples (USD): ${awards?.join("; ") || (awards ? "no matches" : "unavailable")}.`,
    `LDA lobbying reports (USD): ${reports?.join("; ") || (reports ? "no matches" : "unavailable")}.`,
    "Contracts and lobbying use company name matches only. Coverage is partial. These figures do not establish a price direction.",
  ].join(" ");
}
