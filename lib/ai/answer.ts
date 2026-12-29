import { lookup, readyList } from "../directory";
import { hasNvidia, nvidia } from "./nvidia";
import { openAI } from "./openai";
import { claude } from "../ai/claude";
import {
  assets, names, periods, shift, Row, source, percent, cash,
} from "../market";
import { allowance, consume } from "../limits";
import { loadFeed } from "../quotes";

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
  if (image && (!safeImage || !hasNvidia()))
    return Response.json({ error: "This chart cannot be analyzed right now." }, { status: 400 });
  const { messages, images } = await allowance(owner);
  if ((messages.count ?? 0) >= messages.max || (safeImage && (images.count ?? 0) >= images.max))
    return Response.json(
      { error: "Daily limit reached. Allowances reset at midnight UTC." },
      { status: 429 },
    );

  const s2 = mentioned[0] || chosen;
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
    price = cash(v.price);
    change = percent(v.change);
    timeLabel = v.status;
    facts =
      (lookup(s2)?.name || names[s2]) +
      " (" +
      s2 +
      ") last price " +
      cash(v.price) +
      " USD, change " +
      percent(v.change) +
      " (" +
      v.status +
      ").";
    citation = v.provider + " · " + v.time + " · " + v.status;
    const a = feed.history[s2]?.at(-1);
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
      range(feed.history[s2]);
      citation += " · " + source(s2) + " daily candle " + a[0];
    }
  }
  if (req.signal.aborted)
    return Response.json({ error: "Stopped." }, { status: 499 });
  update("Writing an explanation…");

  // Vercel: require a hosted AI provider. No local model fallback.
  const answer =
    hasNvidia()
      ? await nvidia(q, facts + " " + citation, req.signal, safeHistory, safeImage)
      : process.env.OPENAI_API_KEY?.trim()
        ? await openAI(q, facts + " " + citation, req.signal, safeHistory)
        : process.env.ANTHROPIC_API_KEY
          ? await claude(q, facts + " " + citation)
          : null;

  if (!answer)
    return Response.json(
      { error: "No AI provider configured. Set OPENAI_API_KEY, NVIDIA_API_KEY, or ANTHROPIC_API_KEY." },
      { status: 503 },
    );

  update("Finalizing analysis…");
  const reliable = Boolean(answer && answer.trim());
  const quota = reliable ? await consume(owner, !!safeImage) : null;
  if (quota?.blocked) return Response.json({ error: "Daily limit reached." }, { status: 429 });
  return Response.json({
    symbol: s2,
    summary: { price, change, range: rangeLabel, label: timeLabel },
    facts,
    quota,
    citation,
    answer: reliable ? answer : "",
    error: reliable ? "" : "The model returned an empty response. Please retry.",
  });
}
