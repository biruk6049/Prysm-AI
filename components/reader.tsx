"use client";
import { useEffect, useRef, useState } from "react";
import {
  Paperclip,
  ArrowUp,
  Square,
  Copy,
  X,
  ZoomIn,
  Trash2,
  ScanLine,
  Globe2,
  Radar,
  ArrowLeftRight,
  ShieldCheck,
  ChartNoAxesCombined,
  Check,
  Bookmark,
  LoaderCircle,
  Sparkles,
  Activity,
  ChartSpline,
  ArrowUpRight,
} from "lucide-react";
import { cash, names, percent } from "../lib/market";
import type { Quote } from "../lib/quotes";
import { MarketScan } from "./market-scan";
import type { Scan } from "../lib/ai/scan";
import { browserUsage } from "./browser-usage";
import { SignalError, VerdictCard } from "./signal/verdict-card";
import type { Verdict } from "../lib/signal/schema";
import { isForex, fxPrice } from "../lib/forex/pairs";
type Message = {
  at?: number;
  scan?: Scan;
  verdict?: Verdict;
  failed?: boolean;
  summary?: { price: string; change: string; range: string; label: string };
  q: string;
  a: string;
  ai?: boolean;
  citation?: string;
  facts?: string;
  s?: string;
  day?: string;
};
type Analysis = {
  scan?: Scan;
  verdict?: Verdict;
  failed?: boolean;
  id: string;
  owner: string;
  src: string;
  at: number;
  s: string;
  figures: string[];
  symbols: string[];
  label: string;
  quote?: Quote;
  comment?: string;
  question: string;
};
async function saved(owner: string, value?: Analysis | string) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("prysm-chart-library", 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("images", { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = reject;
  });
  return new Promise<Analysis[]>((resolve, reject) => {
    const tx = db.transaction("images", "readwrite"),
      obj = tx.objectStore("images");
    if (typeof value === "string") obj.delete(value);
    else if (value) obj.put(value);
    const r = obj.getAll();
    tx.oncomplete = () => {
      db.close();
      resolve(
        r.result.filter((v) => v.owner === owner).sort((a, b) => b.at - a.at),
      );
    };
    tx.onabort = reject;
  });
}
function dataUrl(f: File) {
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(f);
  });
}
async function quote(s: string, signal?: AbortSignal) {
  return (await fetch("/api/comparison?s=" + encodeURIComponent(s), {
    signal,
    cache: "no-store",
  }).then((r) => (r.ok ? r.json() : null))) as Quote | null;
}
function CopyText({ text }: { text: string }) {
  const [ok, set] = useState(false);
  return (
    <button
      aria-label="Copy answer"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        set(true);
        setTimeout(() => set(false), 2000);
      }}
    >
      {ok ? <Check size={15} /> : <Copy size={15} />} {ok ? "Copied" : "Copy"}
    </button>
  );
}
export function Reader({
  s,
  draft = "",
  period = "1M",
  owner,
  initial = [],
  saveThread,
  saveNote,
}: {
  s?: string;
  draft?: string;
  period?: string;
  owner: string;
  initial?: Message[];
  saveThread?: (m: Message[]) => void;
  saveNote?: (m: Message) => void;
}) {
  const [messages, write] = useState(initial),
    [files, attach] = useState<{ file: File; src: string }[]>([]),
    [library, setLib] = useState<Analysis[]>([]),
    [results, setResults] = useState<Analysis[]>([]),
    [history, show] = useState(false),
    [zoom, setZoom] = useState(""),
    [big, scale] = useState(false),
    [q, ask] = useState(draft),
    [error, fail] = useState(""),
    [drag, hover] = useState(false),
    [busy, wait] = useState(false),
    [step, progress] = useState(-1),
    [focus, setFocus] = useState(-1),
    [usage, meter] = useState("");
  const recent = messages.filter((m) => m.facts).at(-1);
  const timeline = [...messages, ...results].sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
  const empty = !messages.length && !results.length && step < 0;
  const input = useRef<HTMLInputElement>(null),
    ctrl = useRef<AbortController | null>(null),
    dialog = useRef<HTMLDialogElement>(null),
    area = useRef<HTMLDivElement>(null);
  function load(value?: Analysis | string) {
    saved(owner, value)
      .then(setLib)
      .catch(() =>
        fail("Local storage unavailable. Allow site storage to save charts."),
      );
  }
  function quota() {
    fetch("/api/usage")
      .then((r) => r.json())
      .then((v) => {
        const local = v.messages.count == null ? browserUsage(owner) : null;
        meter(
          v.model +
            " · " +
            (v.messages.count ?? local?.messages ?? "—") +
            "/" +
            v.messages.max +
            " messages · " +
            (v.images.count ?? local?.images ?? "—") +
            "/" +
            v.images.max +
            " charts" +
            (local ? " · This browser" : ""),
        );
      })
      .catch(() => {});
  }
  useEffect(() => {
    load();
    quota();
    return () => ctrl.current?.abort();
  }, [owner]);
  useEffect(() => {
    if (zoom) dialog.current?.showModal();
  }, [zoom]);
  useEffect(() => {
    const el = area.current;
    if (!el || !(messages.length || results.length || step >= 0)) return;
    const latest = el.querySelectorAll("article");
    const last = latest.item(latest.length - 1);
    if (last && step < 0 && (messages.at(-1)?.verdict || messages.at(-1)?.scan || results.at(-1)?.verdict || results.at(-1)?.scan))
      el.scrollTop += last.getBoundingClientRect().top - el.getBoundingClientRect().top;
    else el.scrollTop = el.scrollHeight;
  }, [messages, results, step]);
  async function add(incoming: File[]) {
    if (busy) return;
    fail("");
    show(false);
    for (const f of incoming) {
      if (
        !/^image\/(png|jpeg|webp)$/.test(f.type) ||
        f.size > 3 * 1024 * 1024
      ) {
        fail("Choose a PNG, JPG or WebP up to 3 MB.");
        continue;
      }
      if (files.length + incoming.indexOf(f) >= 3) {
        fail("Up to three images fit in one message.");
        break;
      }
      const src = await dataUrl(f);
      attach((prev) => [...prev, { file: f, src }].slice(0, 3));
    }
  }
  useEffect(() => {
    function paste(e: ClipboardEvent) {
      const items = Array.from(e.clipboardData?.files || []);
      if (items.length) {
        e.preventDefault();
        void add(items);
      }
    }
    document.addEventListener("paste", paste);
    return () => document.removeEventListener("paste", paste);
  });
  async function send(question: string) {
    if (busy || (!question.trim() && !files.length)) return;
    const abort = (ctrl.current = new AbortController()),
      signal = AbortSignal.any([abort.signal, AbortSignal.timeout(150000)]);
    const at = Date.now();
    wait(true);
    ask("");
    fail("");
    show(false);
    const historyPayload = messages
      .filter((m) => m.ai && m.q && m.a)
      .slice(-5)
      .flatMap((m) => [
        { role: "user", content: m.q.slice(0, 400) },
        { role: "assistant", content: m.a.slice(0, 800) },
      ]);
    async function request(prompt: string, image?: string) {
      const response = await fetch("/api/analyst", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal,
        body: JSON.stringify({
          q: prompt, s, period, image, history: historyPayload,
          previous: image ? undefined : recent?.scan?.rows.map(r => r.symbol) ?? (recent?.s ? [recent.s] : undefined),
        }),
      });
      if (response.status === 401) {
        location.assign("/login?next=" + encodeURIComponent(location.pathname));
      }
      if (!response.ok || !response.body) throw Error();
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) throw Error("Missing analysis");
        buffer += chunk.value;
        const frames = buffer.split("\n\n");
        buffer = frames.pop() || "";
        for (const frame of frames) {
          const info = JSON.parse(frame.slice(6));
          if (info.final) {
            const v = info.final as Partial<Verdict> & {
              answer?: string; error?: string; citation?: string; facts?: string; quota?: unknown;
              symbol?: string; scan?: Scan; quote?: Quote; summary?: Message["summary"];
            };
            if (v.answer && v.quota === null) browserUsage(owner, image ? "image" : "text");
            const verdict = v.signal && v.hash ? { signal: v.signal, hash: v.hash, reason: v.reason } : undefined;
            if (verdict) window.dispatchEvent(new Event("prysm:signals"));
            return { ...v, verdict, failed: !verdict && !v.scan, text: v.answer || v.error || "Analysis unavailable." };
          }
          if (image) progress(/Comparing|trend|verdict/.test(info.progress) ? 2 : 1);
          else write([...messages, { at, q: question, a: info.progress }]);
        }
      }
    }
    try {
      if (files.length) {
        for (const [i, f] of files.entries()) {
          setFocus(i);
          progress(0);
          const prompt = question.trim() && question !== "Compare with live price"
            ? question.trim()
            : "Analyze this chart alongside available market data, highlighting trend structure, key levels, bullish and bearish cases, and risks.";
          const v = await request(prompt, f.src);
          const a: Analysis = {
            id: crypto.randomUUID(),
            owner,
            at: Date.now(),
            src: f.src,
            s: v.symbol || "Markets",
            quote: v.quote,
            verdict: v.verdict,
            scan: v.scan,
            failed: v.failed,
            comment: [v.text, v.citation].filter(Boolean).join("\n\n"),
            symbols: [],
            figures: [],
            label: "",
            question: question || "Compare with live price",
          };
          setResults((prev) => [...prev, a]);
        }
        attach([]);
      } else {
        const record = {
          at,
          q: question,
          day: new Date().toISOString().slice(0, 10),
        };
        write([...messages, { ...record, a: "Checking source data…" }]);
        const v = await request(question);
        const next = [...messages, {
          ...record, s: v.symbol, scan: v.scan, summary: v.summary, a: v.text,
          ai: !!v.answer && (!v.scan || v.scan.model), verdict: v.verdict,
          failed: v.failed, citation: v.citation, facts: v.facts,
        }].slice(-30);
        write(next);
        if (v.facts) saveThread?.(next.filter((m) => m.facts));
      }
    } catch {
      if (!files.length) write(messages);
      ask(question);
      fail(
        abort.signal.aborted
          ? "Analysis stopped."
          : "Connection interrupted. Please try again.",
      );
    } finally {
      progress(-1);
      setFocus(-1);
      wait(false);
      quota();
    }
  }
  function card(a: Analysis) {
    const v = a.quote,
      n = Number(a.label.replace(/[^.0-9]/g, "")),
      delta = v && n > 0 ? 100 * (v.price / n - 1) : 0;
    const line = v
      ? (isForex(a.s) ? fxPrice(a.s, v.price) : cash(v.price)) + " · " + v.provider + " · " + v.time + " · " + v.status
      : "Market data unavailable";
    const has = library.some((x) => x.id === a.id);
    return (
      <article className="r3analysis" key={a.id}>
        {a.verdict ? <VerdictCard verdict={a.verdict} explanation={a.comment || ""} />
          : a.failed && <SignalError message={a.comment || "Try again."} />}
        <button
          className="r3shot"
          aria-label="Enlarge chart"
          onClick={() => setZoom(a.src)}
        >
          <img alt="Uploaded chart" src={a.src} />
          <ZoomIn size={18} />
        </button>
        <small>{new Date(a.at).toLocaleString()}</small>
        {a.scan ? (
          <MarketScan scan={a.scan} />
        ) : !a.failed && a.figures.length > 0 ? (
          <>
            <b>From your screenshot</b>
            <p>
              Check the detected symbol and price label. The chart may contain
              several axis values.
            </p>
            <div className="row">
              <select
                aria-label="Image symbol"
                disabled={history}
                value={a.s}
                onChange={async (e) => {
                  const key = e.target.value;
                  const price = await quote(key);
                  setResults((old) =>
                    old.map((x) =>
                      x.id === a.id
                        ? {
                            ...x,
                            s: key,
                            quote: price || undefined,
                            comment: undefined,
                          }
                        : x,
                    ),
                  );
                }}
              >
                {a.symbols.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
              <select
                aria-label="Image price"
                disabled={history}
                value={a.label}
                onChange={(e) => {
                  const label = e.target.value;
                  setResults((old) =>
                    old.map((x) => (x.id === a.id ? { ...x, label } : x)),
                  );
                }}
              >
                {a.figures.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </div>
          </>
        ) : !a.failed && v && (
          <p>
            Compared with {a.s}. Check that it matches your
            screenshot.
          </p>
        )}
        {v && <b>{v.reference ? "Daily reference" : "Market data"}</b>}
        {v && <small className="r3source">
          {a.s} · {line}
        </small>}
        {v && n > 0 && (
          <p className={Math.abs(delta) > 1 ? "r3warning" : ""}>
            The quote is {percent(delta)} from the selected label.{" "}
            {Math.abs(delta) > 1 &&
              "The image may be older or show a different price scale."}
          </p>
        )}
        {a.comment && !a.verdict && !a.failed && (
          <p style={{ whiteSpace: "pre-line", lineHeight: 1.6 }}>{a.comment}</p>
        )}
        <div className="r3tools">
          {history ? (
            <button onClick={() => load(a.id)}>
              <Trash2 size={15} /> Delete
            </button>
          ) : (
            <button onClick={() => load(a)}>
              <Bookmark size={15} />
              {has &&
              library.some(
                (x) => x.id === a.id && x.label === a.label && x.s === a.s,
              )
                ? "Saved on device"
                : "Save analysis"}
            </button>
          )}
          <CopyText text={a.scan ? a.comment || "" : [a.s, a.label, line, a.comment].join(" ")} />
        </div>
        <small>
          {a.comment
            ? "AI-generated, not advice"
            : "Verify chart labels before relying on them"}
        </small>
      </article>
    );
  }
  return (
    <section
      className="panel r3reader memberReader"
      onDragOver={(e) => {
        e.preventDefault();
        hover(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) hover(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        hover(false);
        void add([...e.dataTransfer.files]);
      }}
    >
      {drag && (
        <div className="r3drop">
          <ScanLine />
          Drop your chart to analyse it
        </div>
      )}
      <div className="r3top">
        <span className="row scanScope"><Globe2 size={17} />{s || "All markets"}</span>
        <div className="r3filters">
          <button aria-pressed={!history} onClick={() => show(false)}>
            Chat
          </button>
          <button aria-pressed={history} onClick={() => show(true)}>
            Saved charts
          </button>
        </div>
      </div>
      <div className="r3top">
        <small>{usage}</small>
        {!history && !!(messages.length || results.length) && (
          <button
            disabled={busy}
            onClick={() => {
              write([]);
              setResults([]);
              saveThread?.([]);
            }}
          >
            Clear chat
          </button>
        )}
      </div>
      <div className="r3scroll" ref={area} aria-live="polite">
        {history ? (
          library.length ? (
            library.map(card)
          ) : (
            <div className="r3welcome">
              <ChartNoAxesCombined size={50} />
              <p>Charts you save appear here on this device.</p>
              <button
                className="secondary"
                onClick={() => input.current?.click()}
              >
                Upload a chart
              </button>
            </div>
          )
        ) : (
          <>
            {empty && (
              <div className="analystIntro">
                <div className="prysmOrbit" aria-hidden="true">
                  <img src="/mark.svg" width="32" height="34" alt="" />
                </div>
                <h2>{s ? `Explore ${names[s] || s}` : <>Where’s the <em>momentum?</em></>}</h2>
                <p>{s ? "Ask about this chart or compare it with other markets."
                  : "Scan crypto, US stocks, forex and metals, or name the assets you want to compare."}</p>
                {!s && !files.length && <div className="scanStarters">
                  {[
                    { title: "Market scan", icon: Radar, prompt: "Which setups look strongest across all markets?" },
                    { title: "Compare", icon: ArrowLeftRight, prompt: "Compare BTC, NVDA and gold for the next session." },
                    { title: "Risk check", icon: ShieldCheck, prompt: "Which trends could reverse across all markets?" },
                  ].map(({ title, icon: Icon, prompt }) => (
                    <button key={title} title={prompt} onClick={() => send(prompt)} disabled={busy}>
                      <span><Icon size={18} />{title}<ArrowUpRight size={15} /></span>
                      <span className="promptText">{prompt}</span>
                    </button>
                  ))}
                </div>}
              </div>
            )}
            {timeline.map((m, i) => "src" in m ? card(m) : (
              <article key={m.at ?? i}>
                <div className="question">{m.q}</div>
                <div className="answerHead">
                  <img
                    className="prysmMark"
                    src="/mark.svg"
                    width="17"
                    height="18"
                    alt=""
                  />
                  {m.scan && !m.scan.model ? "Prysm" : "Prysm AI"} {m.s && <span>{m.s}</span>}
                  {busy && step < 0 && i === timeline.length - 1 && (
                    <LoaderCircle size={15} className="thinking" />
                  )}
                </div>
                {m.verdict ? <VerdictCard verdict={m.verdict} explanation={m.a} />
                  : m.failed ? <SignalError message={m.a} />
                  : <p style={{ whiteSpace: "pre-line", lineHeight: 1.6 }}>{m.ai && !m.scan && "Archived analysis · "}{m.a}</p>}
                {m.scan && <MarketScan scan={m.scan} inspect={busy || files.length ? undefined :
                  symbol => send(`Analyze ${symbol} and explain the risk and invalidation level.`)} />}
                {m.summary && (
                  <div className="checkedQuote">
                    <div>
                      <small>Quote</small>
                      <strong>{m.summary.price}</strong>
                    </div>
                    <div>
                      <small>{m.summary.label} change</small>
                      <strong
                        className={
                          m.summary.change.startsWith("-") ? "down" : "up"
                        }
                      >
                        {m.summary.change}
                      </strong>
                    </div>
                    {m.summary.range && (
                      <div>
                        <small>Daily low – high</small>
                        <strong>{m.summary.range}</strong>
                      </div>
                    )}
                  </div>
                )}
                {m.facts && (
                  <details className="sourceDetail">
                    <summary>View source figures</summary>
                    <p className="facts" style={{ whiteSpace: "pre-line" }}>{m.facts}</p>
                  </details>
                )}
                {m.citation && <small className="r3source">{m.citation}</small>}
                {m.facts && (
                  <div className="r3tools">
                    <CopyText text={[m.a, m.facts, m.citation].join("\n")} />
                    {saveNote && (
                      <button onClick={() => saveNote(m)}>Save as note</button>
                    )}
                    <small>
                      {m.ai ? "AI-generated, not advice" : "Source data"}
                    </small>
                  </div>
                )}
              </article>
            ))}
            {step >= 0 && (
              <div className="r3steps">
                <div className="r3shot scanning">
                  <img src={files[focus]?.src} alt="Processing chart" />
                </div>
                {[
                  "Reading the chart",
                  "Checking live data",
                  "Writing the analysis",
                ].map((t, i) => (
                  <span key={t} className={i <= step ? "up" : ""}>
                    {t}
                  </span>
                ))}
              </div>
            )}
          </>
        )}
      </div>
      <input
        hidden
        type="file"
        ref={input}
        multiple
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          void add([...(e.target.files || [])]);
          e.target.value = "";
        }}
      />
      {!history && (
        <>
          {(!!files.length || !!s || !empty) && !busy && <div className="r3chips">
            {(files.length
              ? [
                  "Explain this chart",
                  "Compare with live price",
                  "Explain the daily range",
                ]
              : !s ? ["Scan all markets", "Compare BTC and ETH", "Forex outlook"]
              : isForex(s) ? ["Explain Three Black Crows", "Explain Bullish Harami", "Check stop loss and take profit"] : [
                  "Latest price for " + s,
                  "Explain volume",
                  recent ? "Explain the chart range" : "Summarize this session",
                ]
            ).map((t, i) => (
              <button key={t} disabled={busy} onClick={() => send(t)}>
                {i === 0 ? (
                  <Activity size={15} />
                ) : i === 1 ? (
                  <ChartSpline size={15} />
                ) : (
                  <Sparkles size={15} />
                )}
                {t}
                <ArrowUpRight size={13} />
              </button>
            ))}
          </div>}
          <form
            className="r3compose"
            onSubmit={(e) => {
              e.preventDefault();
              send(q.trim());
            }}
          >
            {!!files.length && (
              <div className="r3thumbs">
                {files.map(({ file, src }, i) => (
                  <div key={i}>
                    <button type="button" onClick={() => setZoom(src)}>
                      <img src={src} alt={file.name} />
                    </button>
                    <small>{(file.size / 1048576).toFixed(2)} MB</small>
                    {focus === i ? (
                      <LoaderCircle className="r3spin" />
                    ) : (
                      <button
                        type="button"
                        aria-label="Remove image"
                        disabled={busy}
                        onClick={() => {
                          attach(files.filter((_, n) => n !== i));
                          fail("");
                        }}
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
            <div className="row">
              <button
                type="button"
                className="icon"
                aria-label="Attach chart"
                disabled={busy}
                onClick={() => input.current?.click()}
              >
                <Paperclip size={20} />
              </button>
              <input
                aria-label="Question"
                maxLength={300}
                value={q}
                onChange={(e) => ask(e.target.value)}
                placeholder={s ? `Ask about ${s}…` : "Ask about markets…"}
              />
              {busy ? (
                <button
                  key="stop"
                  type="button"
                  className="primary"
                  aria-label="Stop"
                  onClick={() => ctrl.current?.abort()}
                >
                  <Square size={16} />
                </button>
              ) : (
                <button
                  key="send"
                  className="primary"
                  aria-label="Send"
                  disabled={!q.trim() && !files.length}
                >
                  <ArrowUp size={19} />
                </button>
              )}
            </div>
          </form>
          <small>
            {error ? (
              <span role="alert" className="down">
                {error}
              </span>
            ) : (
              files.length ? "Up to 3 images, 3 MB each · Charts go to NVIDIA. Remove personal details."
                : "Outlooks can change. Check prices and risks before acting."
            )}
          </small>
        </>
      )}
      <dialog
        ref={dialog}
        className="r3lightbox"
        onClose={() => {
          setZoom("");
          scale(false);
        }}
      >
        <div className="r3tools">
          <button onClick={() => scale(!big)}>
            <ZoomIn />
            {big ? "Fit" : "Zoom"}
          </button>
          <button aria-label="Close" onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </div>
        <div>
          <img
            alt="Chart preview"
            style={{ width: big ? "180%" : "100%" }}
            src={zoom || undefined}
          />
        </div>
      </dialog>
    </section>
  );
}
