import { XMLParser } from "fast-xml-parser";
import { unzipSync } from "fflate";
import { z } from "../validation";
import { cached, download } from "./provider";

function xml(text: string) {
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw Error("Unsupported document");
  return new XMLParser({ parseTagValue: false, processEntities: false }).parse(text);
}
const categories = {
  Earnings: /earnings|results|guidance|quarter/i, Deal: /merger|acqui|takeover|deal/i,
  Legal: /lawsuit|court|regulat|investigation|antitrust/i, Analyst: /upgrade|downgrade|analyst|price target/i,
  Risk: /halt|recall|offering|bankrupt|delist|warning/i,
};
export function headlines(text: string) {
  const items = xml(text)?.rss?.channel?.item ?? [];
  return [items].flat().flatMap(item => {
    const time = Date.parse(item?.pubDate);
    if (!Number.isFinite(time) || typeof item?.title !== "string" ||
        typeof item.link !== "string" || !/^https:\/\/([a-z0-9-]+\.)*yahoo\.com\//i.test(item.link)) return [];
    const title = item.title.slice(0, 300).replaceAll("&amp;", "&").replaceAll("&apos;", "'");
    return [{ title, time, url: item.link, tags: Object.entries(categories).filter(([, re]) => re.test(title)).map(([k]) => k) }];
  }).sort((a,b) => b.time - a.time).slice(0, 8);
}

const fact = z.object({ start: z.string(), end: z.string(), filed: z.string(), val: z.number(),
  form: z.string(), accn: z.string().regex(/^\d{10}-\d\d-\d{6}$/) });
type Fact = z.infer<typeof fact>;
export function quarters(gaap: Record<string, { units?: Record<string, unknown[]> }>, cik: string) {
  // Use only explicitly reported single quarters. A fiscal year or YTD value is not a quarter.
  function series(tags: string[], units = "USD") {
    const results = new Map<string, Fact>();
    for (const key of tags) {
      for (const value of gaap[key]?.units?.[units] ?? []) {
        const parsed = fact.safeParse(value);
        if (!parsed.success) continue;
        const f = parsed.data;
        const length = (Date.parse(f.end) - Date.parse(f.start)) / 86400000;
        if (!(length >= 75 && length <= 105) || !/^10-[QK](\/A)?$/.test(f.form)) continue;
        if ((results.get(f.end)?.filed ?? "") < f.filed) results.set(f.end, f);
      }
    }
    return results;
  }
  const revenue = series(["RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet"]);
  const income = series(["NetIncomeLoss", "ProfitLoss"]);
  const eps = series(["EarningsPerShareDiluted"], "USD/shares");
  const rows = [...revenue.values()].sort((a,b) => b.end.localeCompare(a.end));
  return rows.slice(0, 4).map(row => {
    const prior = rows.find(r => Math.abs((Date.parse(row.end) - Date.parse(r.end)) / 86400000 - 365) <= 10);
    const net = income.get(row.end)?.val;
    return { end: row.end, revenue: row.val, eps: eps.get(row.end)?.val, net,
      margin: net != null && row.val ? 100 * net / row.val : undefined,
      growth: prior?.val ? 100 * (row.val / prior.val - 1) : undefined,
      url: `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${row.accn.replaceAll("-", "")}/${row.accn}-index.htm` };
  });
}

async function filings(ticker: string, agent: string) {
  const companies = await cached("ciks", 86400, async () =>
    Object.values(JSON.parse((await download("https://www.sec.gov/files/company_tickers.json", agent)).toString())) as
      { ticker: string; cik_str: number }[]);
  const company = companies.find(c => c.ticker === ticker);
  if (!company || !Number.isSafeInteger(company.cik_str)) throw Error("Company ID unavailable");
  const cik = String(company.cik_str).padStart(10, "0");
  const [facts, submissions] = await Promise.all([
    download(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`, agent, 24_000_000),
    download(`https://data.sec.gov/submissions/CIK${cik}.json`, agent, 6_000_000),
  ]);
  const recent = JSON.parse(submissions.toString()).filings.recent;
  const reports = (recent.form as string[]).flatMap((form, i) => {
    const id = recent.accessionNumber[i];
    if (!/^10-[QK]$|^8-K$/.test(form) || !/^\d{10}-\d\d-\d{6}$/.test(id)) return [];
    return [{ form, date: String(recent.filingDate[i]), items: String(recent.items[i] || ""),
      url: `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${id.replaceAll("-", "")}/${id}-index.htm` }];
  }).slice(0, 6);
  return { reports, quarters: quarters(JSON.parse(facts.toString()).facts["us-gaap"], cik) };
}

export async function research(symbol: string) {
  const ticker = symbol.replace(/\.US$/, "").replaceAll(".", "-");
  const contact = process.env.SEC_USER_AGENT?.trim();
  const configured = !!contact && /\S+@\S+\.\S+/.test(contact);
  const [news, sec] = await Promise.all([
    cached(`news:${ticker}`, 600, async () => headlines((await download(
      `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(ticker)}&region=US&lang=en-US`)).toString())).catch(() => null),
    configured ? cached(`sec:${ticker}`, 3600, () => filings(ticker, contact!)).catch(() => null) : null,
  ]);
  return { news, sec, configured };
}
export type Research = Awaited<ReturnType<typeof research>>;

export function houseIndex(bytes: Uint8Array, year: number) {
  const name = `${year}FD.xml`;
  const files = unzipSync(bytes, { filter: f => f.name === name && f.originalSize < 12_000_000 });
  const members = xml(new TextDecoder().decode(files[name])).FinancialDisclosure.Member;
  return (members as Record<string, string>[]).flatMap(m => {
    if (m.FilingType !== "P" || !/^\d{4,12}$/.test(m.DocID)) return [];
    const time = Date.parse(`${m.FilingDate} UTC`);
    if (!Number.isFinite(time)) return [];
    return [{ member: `${m.First} ${m.Last}`, date: new Date(time).toISOString().slice(0, 10),
      id: m.DocID, url: `https://disclosures-clerk.house.gov/public_disc/ptr-pdfs/${year}/${m.DocID}.pdf` }];
  }).sort((a,b) => b.date.localeCompare(a.date));
}
export async function disclosures(member: string) {
  const now = new Date(), year = now.getUTCFullYear();
  const years = now.getUTCMonth() === 0 ? [year, year - 1] : [year];
  const results = await Promise.allSettled(years.map(y => cached(`house:${y}`, 3600, async () =>
    houseIndex(await download(`https://disclosures-clerk.house.gov/public_disc/financial-pdfs/${y}FD.zip`), y))));
  if (results.every(r => r.status === "rejected")) throw Error("Index unavailable");
  const filings = results.flatMap(r => r.status === "fulfilled" ? r.value : []);
  return { filings: filings.filter(f => f.member.toLowerCase().includes(member.toLowerCase())).slice(0, 20),
    unavailable: years.filter((_, i) => results[i].status === "rejected") };
}
export type Disclosures = Awaited<ReturnType<typeof disclosures>>;
