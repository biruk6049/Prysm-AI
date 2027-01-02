import type { Research, Disclosures } from "../lib/day-trader/research";
import type { Records } from "../lib/day-trader/records";
import { cash, date, percent } from "../lib/market";

const link = { target: "_blank", rel: "noopener noreferrer" };
const dollars = (value: number) => value.toLocaleString("en-US", {
  style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2,
});

export function PublicRecords({ data }: { data: Records }) {
  return <>
    <section className="panel"><h2>Off-exchange short volume</h2>
      <p>FINRA · Short sales as a share of reported off-exchange volume. This measures daily activity, separate from outstanding short interest.</p>
      <div className="dtStats">{data.volumes.map(({day, url, value, available}) =>
        <a key={day} href={url} {...link}>{date(day,false)} ↗
          <strong>{value ? (value.short / value.total * 100).toFixed(1) + "%" : "—"}</strong>
          <small>{value ? `${Math.round(value.short).toLocaleString()} short` : available ? "No match" : "File unavailable"}</small>
        </a>)}</div>
    </section>
    <p>Recent name matches for {data.name}. Subsidiaries and alternate names may be missing. Check each filing to verify the company.</p>
    <div className="dtGrid">
      <section className="panel"><h2>Lobbying disclosures</h2><p>LDA.gov · Latest registrations and reports</p>
        {!data.reports?.length && <p>{data.reports ? "No recent name matches." : "Lobbying data unavailable."}</p>}
        {data.reports?.map(r => <a key={r.filing_uuid} className="dtLine" {...link}
          href={`https://lda.gov/filings/public/filing/${r.filing_uuid}/print/`}>
          <span>{r.registrant.name} ↗<small>{r.client.name} · {r.filing_type_display} · {date(r.dt_posted)}</small></span>
          {r.expenses != null ? `Expenses ${dollars(r.expenses)}` : r.income != null ? `Income ${dollars(r.income)}` : "—"}
        </a>)}
      </section>
      <section className="panel"><h2>Federal contracts</h2><p>USAspending · Awards with activity in the past two years</p>
        {!data.awards?.length && <p>{data.awards ? "No recent name matches." : "Award data unavailable."}</p>}
        {data.awards?.map(r => <a key={r.generated_internal_id} className="dtLine" {...link}
          href={`https://www.usaspending.gov/award/${r.generated_internal_id}`}>
          <span>{r["Awarding Agency"]} ↗<small>{r["Recipient Name"]} · Start {date(r["Start Date"])}</small></span>
          {r["Award Amount"] == null ? "—" : cash(r["Award Amount"])}
        </a>)}
      </section>
    </div>
  </>;
}

export function CompanyResearch({ data, ticker }: { data: Research; ticker: string }) {
  return <div className="dtGrid">
    <section className="panel"><h2>Headlines · {ticker}</h2>
      <p>Yahoo Finance · Tags use headline keywords. Read the source before relying on a claim.</p>
      {!data.news?.length && <p>{data.news ? "No headlines found." : "Headline feed unavailable."}</p>}
      {data.news?.map((n,i) => <a key={i} className="dtLine" href={n.url} {...link}>
        <span>{n.title} ↗<small>{new Date(n.time).toLocaleString()} · {n.tags.join(" · ") || "News"}</small></span>
      </a>)}
    </section>
    <section className="panel"><h2>Company filings</h2>
      <p>SEC EDGAR · Latest directly reported quarters. Annual and cumulative amounts excluded.</p>
      {!data.sec && <p>{data.configured ? "SEC feed unavailable." : "SEC feed requires a server contact."}</p>}
      {data.sec && !data.sec.quarters.length && <p>No comparable quarters found.</p>}
      {data.sec?.quarters.map(q => <a key={q.end} href={q.url} className="dtLine" {...link}>
        <span>{date(q.end)} ↗<small>Net {q.net == null ? "—" : dollars(q.net)} · Margin {q.margin == null ? "—" : q.margin.toFixed(1) + "%"} · EPS {q.eps ?? "—"}</small></span>
        <span>{dollars(q.revenue)}<small>Revenue {q.growth == null ? "" : percent(q.growth) + " YoY"}</small></span>
      </a>)}
      {data.sec?.reports.map(r => <a key={r.url} className="dtLine" href={r.url} {...link}>
        {r.form} {r.items.includes("2.02") ? "· Results of operations" : ""} ↗ <span>{date(r.date)}</span>
      </a>)}
      <a href={`https://www.sec.gov/edgar/browse/?CIK=${encodeURIComponent(ticker)}`} {...link}>Search EDGAR ↗</a>
    </section>
  </div>;
}

export function HouseFilings({ data }: { data: Disclosures }) {
  return <>
    <p>House Clerk · Periodic transaction reports across all stocks. Open the PDF to check the owner, transaction date and reported amount range.</p>
    {!!data.unavailable.length && <p>Index unavailable for {data.unavailable.join(", ")}.</p>}
    {!data.filings.length && <p>No matching reports in the available index.</p>}
    {data.filings.map(f => <a key={f.url} href={f.url} {...link} className="dtLine">
      <span>{f.member}<small>Filed {date(f.date)}</small></span>PDF #{f.id} ↗
    </a>)}
  </>;
}
