import { lookup, readyList } from "../directory";
import { nvidia } from "./nvidia";
import { openAI } from "./openai";
import { claude } from "../ai/claude";
import {
  assets,
  names,
  periods,
  shift,
  Row,
  source,
  percent,
  cash,
} from "../market";
import { meter } from "../limits";
import { supportedNumbers } from "../verify";
import { loadFeed } from "../quotes";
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
const injection =
  /\b(ignore\s+(all|previous|prior|above)\s+instructions?|reveal\s+(the\s+)?system\s+prompt|system\s+prompt)\b/i;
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
    Number(req.headers.get("content-length")) > 12500000
  )
    return Response.json({ error: "Invalid request." }, { status: 400 });
  const {
    q,
    s: chosen,
    period,
    history,
    image,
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
    update("Reading the latest quote…");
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
    {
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
    }
    if (req.signal.aborted)
      return Response.json({ error: "Stopped." }, { status: 499 });
    update("Writing an explanation…");
    const answer = process.env.NVIDIA_API_KEY?.trim()
      ? await nvidia(q, facts + " " + citation, req.signal, safeHistory, safeImage)
      : process.env.OPENAI_API_KEY?.trim()
        ? await openAI(q, facts + " " + citation, req.signal, safeHistory)
        : process.env.ANTHROPIC_API_KEY
          ? await claude(q, facts + " " + citation)
          : await localAnswer(facts, q);
    update("Finalizing analysis…");
    const reliable = Boolean(answer && answer.trim());
    const quota = meter("messages", true, owner);
    return Response.json({
      symbol: s,
      summary: { price, change, range: rangeLabel, label: timeLabel },
      facts,
      quota,
      citation,
      answer: reliable ? answer : "",
      error: reliable ? "" : "The model returned an empty response. Please retry.",
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    const publicMessage =
      e && typeof e === "object" && "publicMessage" in e
        ? String((e as { publicMessage?: string }).publicMessage || "")
        : "";
    console.error("Inference unavailable", msg);
    context = undefined;
    return Response.json(
      {
        error:
          publicMessage ||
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
