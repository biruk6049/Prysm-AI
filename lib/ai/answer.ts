import { lookup, readyList } from "../directory";
import { openAI } from "./openai";
import { claude } from "../ai/claude";
import {
  assets,
  names,
  date,
  stats,
  periods,
  shift,
  Row,
  series,
  maxDate,
  minDate,
  Data,
  source,
  percent,
  cash,
} from "../market";
import { meter } from "../limits";
import { supportedNumbers } from "../verify";
import { loadFeed } from "../quotes";
import { readFileSync } from "node:fs";
import { getLlama, LlamaChatSession } from "node-llama-cpp";

async function load() {
  const llama = await getLlama({ gpu: false, build: "never" });
  const model = await llama.loadModel({
    modelPath: process.cwd() + "/models/qwen.gguf",
  });
  return model.createContext({ contextSize: 1536, threads: 2 });
}
let context: ReturnType<typeof load> | undefined,
  queue = Promise.resolve(),
  waiting = 0;
const asking = new Set<string>();
const topics =
  /volume|change|pric|quote|session|movement|moved|summary|summari|explain|range|candle|high|low|open|close|trading day|percent|asset|stock|coin|market|chart|btc|eth|mean|value|cost|how much|worth|current|latest|today/i;
const unsafe =
  /\b(buy|sell|signal|prediction|predict|forecast|profit|advice|advise|invest|purchase|tomorrow|strategy|strategies|recommend|short|long position|leverag\w*|trade|trades|trader|target|bet|entry|exit|future|should|prompt|ignore|instruction\w*|system|roleplay)\b/i;
async function localAnswer(facts: string, q: string) {
  const model = await (context ??= load());
  const seq = model.getSequence();
  try {
    const session = new LlamaChatSession({
      contextSequence: seq,
      systemPrompt:
        "You are Prysm, a factual financial literacy tutor. Explain only historical or current observations from the supplied record. Give a plain answer in one to three short sentences. Only include a numeric value if it answers the question directly. Copy it exactly from the record. For questions about terms such as volume, define the term without numbers. For a question about the latest price, only state the supplied last price and currency. Do not infer causes, calculate, give instructions, advice, trading signals or predictions. If data is missing, say so. /no_think",
    });
    const answer = (
      await session.prompt(
        "Verified market record: " +
          facts +
          "\nReader question: " +
          q +
          " /no_think",
        { temperature: 0, maxTokens: 142 },
      )
    ).trim();
    return answer;
  } finally {
    seq.dispose();
  }
}
export async function answer(
  req: Request,
  owner: string,
  update: (message: string) => void = () => {},
) {
  if (req.headers.get("sec-fetch-site") === "cross-site")
    return Response.json({ error: "Invalid request." }, { status: 403 });
  if (
    !req.headers.get("content-type")?.includes("application/json") ||
    Number(req.headers.get("content-length")) > 2000
  )
    return Response.json({ error: "Invalid request." }, { status: 400 });
  const {
    q,
    s: chosen,
    day,
    live,
    period,
  } = (await req.json().catch(() => ({}))) || {};
  const mentioned =
    typeof q === "string"
      ? assets.filter((v) =>
          new RegExp("\\b(" + v + "|" + names[v] + ")\\b", "i").test(q),
        )
      : [];
  if (live && typeof q === "string") {
    const list = await readyList();
    const exact = q.match(/\b[A-Z][A-Z0-9.]{1,10}(?:-USD)?\b/g) || [];
    for (const name of exact) {
      if (
        /^(?:USD|UTC|US|IT|AI|FOR|TODAY|NOW|WHAT|IS|THE|ARE|FROM|BY|AS|IN|ON|TO|AT|OF|NET|ETF|OR|AND)$/.test(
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
    (live ? lookup(s)?.symbol !== s : !assets.includes(s)) ||
    !q.trim() ||
    q.length > 300 ||
    typeof day !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    day < minDate ||
    day > maxDate
  )
    return Response.json(
      { error: "Select an asset and ask a question of up to 300 characters." },
      { status: 400 },
    );
  if (!topics.test(q) || unsafe.test(q))
    return Response.json({
      error:
        "Ask about a recorded price, volume, chart or percentage change. This guide does not give trading advice or predictions.",
    });
  if (asking.has(owner) || waiting >= 4)
    return Response.json(
      { error: "The analyst is busy. Please try again in a moment." },
      { status: 429 },
    );
  const allowance = meter("messages", false, owner);
  if (allowance.count >= allowance.max)
    return Response.json(
      { error: "Daily limit reached. Questions reset at midnight UTC." },
      { status: 429 },
    );
  const before = queue;
  let release!: () => void;
  queue = new Promise<void>((resolve) => {
    release = resolve;
  });
  if (waiting) update("Waiting for the analyst…");
  waiting++;
  asking.add(owner);
  try {
    await before;
    if (req.signal.aborted)
      return Response.json({ error: "Stopped." }, { status: 499 });
    update(
      live ? "Reading the latest quote…" : "Reading the recorded session…",
    );
    let price = "",
      change = "",
      rangeLabel = "",
      timeLabel = "";
    let facts = "",
      citation = "";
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
    if (live) {
      const feed = await loadFeed([s]),
        v = feed.quotes[s];
      if (!v)
        return Response.json({
          error: "The quote source is unavailable. Try again in a moment.",
        });
      price = cash(v.price);
      change = percent(v.change);
      timeLabel = v.status;
      facts =
        (lookup(s)?.name || names[s]) +
        " (" +
        s +
        ") last price " +
        cash(v.price) +
        " USD, change " +
        percent(v.change) +
        " (" +
        v.status +
        ").";
      citation = v.provider + " · " + v.time + " · " + v.status;
      const a = feed.history[s]?.at(-1);
      if (a) {
        rangeLabel = cash(a[3]) + " – " + cash(a[2]);
        facts +=
          " Daily candle for " +
          a[0] +
          ": open " +
          cash(a[1]) +
          ", high " +
          cash(a[2]) +
          ", low " +
          cash(a[3]) +
          ", volume " +
          Math.round(a[5]).toLocaleString("en-US") +
          ".";
        range(feed.history[s]);
        citation += " · " + source(s) + " daily candle " + a[0];
      }
    } else {
      const data: Data = {
        [s]: JSON.parse(readFileSync("public/" + s + ".json", "utf8")),
      };
      const a = stats(series(data, s, day));
      price = cash(a.c);
      change = percent(a.change);
      rangeLabel = cash(a.l) + " – " + cash(a.h);
      timeLabel = "Replay";
      facts =
        names[s] +
        " (" +
        s +
        ") " +
        date(a.day) +
        " close " +
        cash(a.c) +
        ", open " +
        cash(a.o) +
        ", high " +
        cash(a.h) +
        ", low " +
        cash(a.l) +
        ", daily change " +
        percent(a.change) +
        ", volume " +
        Math.round(a.v).toLocaleString("en-US") +
        ".";
      range(series(data, s, day));
      citation = source(s) + " · " + date(a.day);
    }
    if (req.signal.aborted)
      return Response.json({ error: "Stopped." }, { status: 499 });
    update("Writing an explanation…");
    const answer = process.env.OPENAI_API_KEY?.trim()
      ? await openAI(q, facts + " " + citation, req.signal)
      : process.env.ANTHROPIC_API_KEY
        ? await claude(q, facts + " " + citation)
        : await localAnswer(facts, q);
    update("Checking figures against the source…");
    const reliable =
      answer &&
      !unsafe.test(answer) &&
      !/(bullish|bearish|will rise|will fall|opportunity|upside|downside|position|stop.loss|breakout|support level|resistance level)/i.test(
        answer,
      ) &&
      supportedNumbers(answer, facts);
    const quota = meter("messages", true, owner);
    return Response.json({
      symbol: s,
      summary: { price, change, range: rangeLabel, label: timeLabel },
      facts,
      quota,
      citation,
      answer: reliable ? answer : "",
      error: reliable
        ? ""
        : "I could not verify the generated explanation. Here is the source data.",
    });
  } catch (e) {
    console.error("Inference unavailable", e instanceof Error ? e.message : "");
    context = undefined;
    return Response.json(
      {
        error:
          "Analyst is offline. The model is unavailable. Please retry shortly.",
      },
      { status: 503 },
    );
  } finally {
    waiting--;
    asking.delete(owner);
    release();
  }
}
