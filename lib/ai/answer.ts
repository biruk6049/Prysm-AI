import { lookup, readyList } from "../directory";
import { hasNvidia, nvidia } from "./nvidia";
import { openAI } from "./openai";
import { claude } from "../ai/claude";
import {
  names, periods, shift, Row, source, percent, cash,
} from "../market";
import { allowance, consume } from "../limits";
import { loadFeed } from "../quotes";
import { analyze, context, signalFormat } from "../signal/analysis";
import { appendSignal } from "../signal/log";
import { fxPrice, isForex, currencies } from "../forex/pairs";
import { eventDescription } from "../forex/calendar";
import { patternLesson } from "../signal/patterns";
import { referenceStudy } from "../forex/reference-study";
import { marketScope } from "./scope";
import { scanFormat, scanRecords, scanResult } from "./scan";
import { publicRecords, recordFacts } from "../day-trader/records";

const injection =
  /\b(ignore\s+(all|previous|prior|above)\s+instructions?|reveal\s+(the\s+)?system\s+prompt|system\s+prompt)\b/i;

export async function answer(
  req: Request,
  owner: string,
  update: (message: string) => void = () => {},
) {
  if (req.headers.get("sec-fetch-site") === "cross-site")
    return Response.json({ error: "Invalid request." }, { status: 403 });
  if (
    !req.headers.get("content-type")?.includes("application/json") ||
    Number(req.headers.get("content-length")) > 12500000
  )
    return Response.json({ error: "Invalid request." }, { status: 400 });
  const {
    q, s: chosen, period, history, image, previous,
  } = (await req.json().catch(() => ({}))) || {};
  const safeImage =
    typeof image === "string" &&
    /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(image) &&
    image.length <= 12000000
      ? image
      : undefined;
  const safeHistory = Array.isArray(history)
    ? history
        .filter(
          (m): m is { role: "user" | "assistant"; content: string } =>
            Boolean(m) &&
            (m.role === "user" || m.role === "assistant") &&
            typeof m.content === "string" &&
            m.content.trim().length > 0,
        )
        .slice(-10)
        .map((m) => ({ role: m.role, content: m.content.trim().slice(0, 800) }))
    : [];
  if (typeof q !== "string" || !q.trim() || q.length > 300)
    return Response.json(
      { error: "Ask a question of up to 300 characters." },
      { status: 400 },
    );
  if (injection.test(q))
    return Response.json({
      error: "Please ask a question about markets or market data.",
    });
  if (image && (!safeImage || !hasNvidia()))
    return Response.json({ error: "This chart cannot be analyzed right now." }, { status: 400 });
  const { messages, images } = await allowance(owner);
  if ((messages.count ?? 0) >= messages.max || (safeImage && (images.count ?? 0) >= images.max))
    return Response.json(
      { error: "Daily limit reached. Allowances reset at midnight UTC." },
      { status: 429 },
    );

  const directory = await readyList();
  const symbols = marketScope(q, directory, chosen, previous);
  if (!symbols.length || symbols.length > 40)
    return Response.json({ error: "Ask about up to 40 symbols or a market group." }, { status: 400 });
  async function generate(data: string, format = signalFormat) {
    if (hasNvidia()) return nvidia(q, data, req.signal, safeHistory, safeImage, format);
    if (process.env.OPENAI_API_KEY?.trim()) return openAI(q, data, req.signal, safeHistory, format);
    if (process.env.ANTHROPIC_API_KEY) return claude(q, data, req.signal, safeHistory, format);
    throw Error("No provider");
  }
  if (symbols.length > 1) {
    req.signal.throwIfAborted();
    update(`Checking quotes and daily candles for ${symbols.length} instruments…`);
    const feed = await loadFeed(symbols, true, false);
    req.signal.throwIfAborted();
    const records = scanRecords(symbols.map(s => directory.get(s)!), feed, Date.now());
    if (records.every(r => !("source" in r)))
      return Response.json({ error: "No quotes are available for this scan. Please retry shortly." }, { status: 503 });
    update("Comparing trends, risks and possible reversals…");
    const eligible = records.filter(r => !r.blocked).map(r => r.symbol);
    const raw = await generate(JSON.stringify({ eligible, records }), scanFormat).catch(() => "");
    req.signal.throwIfAborted();
    const result = scanResult(records, raw, Date.now());
    if (safeImage && !result.scan.model)
      return Response.json({ error: "Could not verify the chart analysis. Please retry." }, { status: 502 });
    const quota = await consume(owner, !!safeImage);
    if (quota?.blocked) return Response.json({ error: "Daily limit reached." }, { status: 429 });
    return Response.json({ ...result, quota }, { headers: { "Cache-Control": "private, no-store" } });
  }
  const s2 = symbols[0];
  let record: ReturnType<typeof context>;
  if (req.signal.aborted)
    return Response.json({ error: "Stopped." }, { status: 499 });
  update("Reading the latest quote…");
  let price = "", change = "", rangeLabel = "", timeLabel = "";
  let facts = "", citation = "";
  function range(a: Row[]) {
    if (
      !/range|chart/i.test(q) ||
      typeof period !== "string" ||
      !Object.hasOwn(periods, period) ||
      !a.length
    )
      return;
    const from = shift(a.at(-1)![0], -periods[period]);
    const shown = a.filter((r) => r[0] >= from);
    facts +=
      " Daily candles from " +
      shown[0][0] +
      " to " +
      shown.at(-1)![0] +
      " ranged from " +
      cash(Math.min(...shown.map((r) => r[3]))) +
      " to " +
      cash(Math.max(...shown.map((r) => r[2]))) +
      ".";
  }
  const feed = await loadFeed([s2]);
  const v = feed.quotes[s2];
  {
    if (!v)
      return Response.json({
        error: "The quote source is unavailable. Try again in a moment.",
      });
    const fx = isForex(s2);
    const fmt = (value: number) => fx ? fxPrice(s2, value) : cash(value);
    price = fmt(v.price);
    record = context(v, lookup(s2)!.class, feed.history[s2] || []);
    change = percent(v.change);
    timeLabel = v.status;
    facts =
      (lookup(s2)?.name || names[s2]) +
      " (" +
      s2 +
      ") last price " +
      price +
      (fx ? ` ${s2.split("/")[1]}, change ` : " USD, change ") +
      percent(v.change) +
      " (" +
      v.status +
      ").";
    citation = v.provider + " · " + v.time + " · " + v.status;
    if (fx) {
      const [base, counter] = s2.split("/");
      facts += ` Base: ${currencies[base]} (${base}). Quote: ${currencies[counter]} (${counter}).`;
      facts += ` US high-impact calendar: ${eventDescription(Date.now())}.`;
      if (v.reference) {
        const study = referenceStudy(s2,feed.references?.[s2]);
        if (study) facts += ` ${study.text}`;
        facts += " Daily reference only. No live quote or candle pattern can be verified. Use the Forex pattern scanner with a daily broker CSV for historical practice.";
      }
    }
    const a = feed.history[s2]?.at(-1);
    if (a) {
      rangeLabel = fmt(a[3]) + " – " + fmt(a[2]);
      facts +=
        " Daily candle for " +
        a[0] +
        ": open " +
        fmt(a[1]) +
        ", high " +
        fmt(a[2]) +
        ", low " +
        fmt(a[3]) +
        (fx ? "" : ", volume " + Math.round(a[5]).toLocaleString("en-US")) +
        ".";
      if (!fx) range(feed.history[s2]);
      citation += " · " + (fx ? v.provider : source(s2)) + " daily candle " + a[0];
    }
  }
  if (req.signal.aborted)
    return Response.json({ error: "Stopped." }, { status: 499 });
  if (record.market === "stock" && /\b(?:government contracts?|federal contracts?|lobbying|finra|off.exchange|short (?:sale )?volume)\b/i.test(q)) {
    update("Checking public records…");
    const records = await publicRecords(s2, directory.get(s2)!.name);
    facts += " " + recordFacts(records);
    citation += " · FINRA, USAspending and LDA.gov (Day Trader → Public data)";
  }
  update("Checking trend, momentum and risk…");
  try {
    const lesson = patternLesson(q);
    const result = await analyze(record, async (retry) => {
      if (retry) update("Rechecking the verdict…");
      const data = JSON.stringify({ ...record, facts, citation, lesson,
        correction: retry ? "Previous response invalid. Check all required fields, exact market identifiers and timestamp. Include contrary evidence." : undefined,
      });
      return generate(data);
    });
    if (!result) return Response.json({
      error: "We couldn’t verify this analysis after two attempts. No signal was issued. Please retry.",
    }, { status: 502 });
    req.signal.throwIfAborted();
    update("Recording the verified analysis…");
    const quota = await consume(owner, !!safeImage);
    if (quota?.blocked) return Response.json({ error: "Daily limit reached." }, { status: 429 });
    const { signal, reason, answer } = result;
    const hash = await appendSignal(owner, signal, reason);
    return Response.json({
      signal, reason, hash, answer: [isForex(s2) && facts, answer, reason && lesson &&
        `Pattern guide · definitions only\n${lesson}\nLook for a subsequent close beyond the formation in the expected direction and check nearby support or resistance. Patterns can fail.`]
        .filter(Boolean).join("\n\n"), symbol: s2,
      summary: { price, change, range: rangeLabel, label: timeLabel },
      quote: safeImage ? v : undefined,
      facts, quota, citation,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Analysis unavailable. No verified verdict to display. Please retry." }, { status: 503 });
  }
}
