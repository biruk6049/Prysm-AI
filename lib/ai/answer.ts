import { lookup, readyList } from "../directory";
import { hasNvidia, nvidia } from "./nvidia";
import { openAI } from "./openai";
import { claude } from "../ai/claude";
import {
  assets, names, periods, shift, Row, source, percent, cash,
} from "../market";
import { allowance, consume } from "../limits";
import { loadFeed } from "../quotes";
import { analyze, context } from "../signal/analysis";
import { appendSignal } from "../signal/log";
import { extractPairs, fxPrice, isForex, currencies } from "../forex/pairs";
import { eventDescription } from "../forex/calendar";
import { patternLesson } from "../signal/patterns";
import { referenceStudy } from "../forex/reference-study";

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
    q, s: chosen, period, history, image,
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
  const mentioned =
    typeof q === "string"
      ? assets.filter((v) =>
          new RegExp("\\b(" + v + "|" + names[v] + ")\\b", "i").test(q),
        )
      : [];
  if (typeof q === "string") {
    const list = await readyList();
    const fx = extractPairs(q);
    mentioned.push(...fx);
    const exact = q.match(/\b[A-Z][A-Z0-9.]{1,10}(?:-USD)?\b/g) || [];
    for (const name of exact) {
      if ((fx.length || isForex(chosen)) && (Object.hasOwn(currencies, name) ||
        fx.some(p => p.replace("/", "") === name) || /^(?:GOLD|SILVER|FX|FOREX)$/.test(name))) continue;
      if (
        /^(?:TP|SL|ATR|RSI|MACD|SMA|EMA|OHLC|USD|UTC|US|IT|AI|FOR|TODAY|NOW|WHAT|IS|THE|ARE|FROM|BY|AS|IN|ON|TO|AT|OF|NET|ETF|OR|AND)$/.test(
          name,
        )
      )
        continue;
      const id =
        chosen === name + "-USD" || chosen === name + ".US"
          ? chosen
          : lookup(name)?.symbol;
      if (
        id &&
        list.has(id) &&
        !mentioned.includes(id) &&
        !(id.endsWith("-USD") && mentioned.includes(id.slice(0, -4)))
      )
        mentioned.push(id);
    }
  }
  if (mentioned.length > 1)
    return Response.json({
      error: "Choose one asset per question so the figures stay clear.",
    });
  const s = mentioned[0] || chosen;
  if (
    typeof q !== "string" ||
    typeof s !== "string" ||
    lookup(s)?.symbol !== s ||
    !q.trim() ||
    q.length > 300
  )
    return Response.json(
      { error: "Select an asset and ask a question of up to 300 characters." },
      { status: 400 },
    );
  if (injection.test(q))
    return Response.json({
      error: "Please ask a question about the selected asset or market data.",
    });
  if (image && (!safeImage || !hasNvidia()))
    return Response.json({ error: "This chart cannot be analyzed right now." }, { status: 400 });
  const { messages, images } = await allowance(owner);
  if ((messages.count ?? 0) >= messages.max || (safeImage && (images.count ?? 0) >= images.max))
    return Response.json(
      { error: "Daily limit reached. Allowances reset at midnight UTC." },
      { status: 429 },
    );

  const s2 = s;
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
  {
    const feed = await loadFeed([s2]),
      v = feed.quotes[s2];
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
  update("Checking trend, momentum and risk…");
  try {
    const lesson = patternLesson(q);
    const result = await analyze(record, async (retry) => {
      if (retry) update("Rechecking the verdict…");
      const data = JSON.stringify({ ...record, facts, citation, lesson,
        correction: retry ? "Previous response invalid. Check all required fields, exact market identifiers and timestamp. Include contrary evidence." : undefined,
      });
      if (hasNvidia()) return nvidia(q, data, req.signal, safeHistory, safeImage);
      if (process.env.OPENAI_API_KEY?.trim()) return openAI(q, data, req.signal, safeHistory);
      if (process.env.ANTHROPIC_API_KEY) return claude(q, data, req.signal, safeHistory);
      throw Error("No provider");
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
      facts, quota, citation,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Analysis unavailable. No verified verdict to display. Please retry." }, { status: 503 });
  }
}
