import { verifiedMember, signInRequired } from "../../../lib/account";
import { readyList, lookup } from "../../../lib/directory";
import { hub } from "../../../lib/hub";
import { loadFeed } from "../../../lib/quotes";
import { assets } from "../../../lib/market";
import { record } from "../../../lib/records";
export const dynamic = "force-dynamic";
export const maxDuration = 300; // Vercel Pro: 900s, Hobby: 60s
export async function GET(req: Request) {
  const selected =
    new URL(req.url).searchParams.get("symbols")?.split(",") || assets;
  if (selected.length > 20) return new Response(null, { status: 400 });
  if (selected.some((v) => !assets.includes(v))) {
    if (!(await verifiedMember())) return signInRequired();
    await readyList();
  }
  const symbols = [
    ...new Set(selected.map((v) => lookup(v)?.symbol).filter(Boolean)),
  ] as string[];
  if (!symbols.length) return new Response(null, { status: 400 });
  let nextHistory = 0;
  let stop = false,
    timer: ReturnType<typeof setTimeout>;
  function halt() {
    stop = true;
    clearTimeout(timer);
  }
  req.signal.addEventListener("abort", halt, { once: true });
  const body = new ReadableStream({
    start(controller) {
      const send = async () => {
        try {
          const full = Date.now() > nextHistory;
          const data = await loadFeed(
            symbols,
            full,
            !req.url.includes("compact"),
          );
          if (full)
            nextHistory =
              Date.now() +
              (symbols.some((s) => !data.history[s]?.length) ? 15000 : 300000);
          if (stop) return;
          try {
            if (full && symbols.every((s) => assets.includes(s)))
              await record(data);
          } catch {
            console.error("Snapshot storage unavailable");
          }
          controller.enqueue(
            new TextEncoder().encode(
              "data: " +
                JSON.stringify({ ...data, errors: hub.errors }) +
                "\n\n",
            ),
          );
          if (!stop)
            timer = setTimeout(
              send,
              symbols.some((s) => lookup(s)?.class === "crypto") ? 1000 : 10000,
            );
        } catch {
          halt();
          try {
            controller.close();
          } catch {}
        }
      };
      void send();
    },
    cancel: halt,
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
      Connection: "keep-alive",
    },
  });
}
