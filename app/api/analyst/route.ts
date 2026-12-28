import { answer } from "../../../lib/ai/answer";
import { verifiedMember, signInRequired } from "../../../lib/account";
export async function POST(req: Request) {
  const member = await verifiedMember();
  if (!member) return signInRequired();
  const encoder = new TextEncoder();
  let closed = false;
  const body = new ReadableStream({
    async start(out) {
      const send = (data: unknown) => {
        if (!closed && !req.signal.aborted)
          out.enqueue(encoder.encode("data: " + JSON.stringify(data) + "\n\n"));
      };
      try {
        send({ progress: "Checking source data…" });
        const response = await answer(req, member.id, (progress) =>
          send({ progress }),
        );
        send({ final: await response.json() });
      } catch {
        send({
          final: { error: "Analyst is offline. Please try again shortly." },
        });
      } finally {
        if (!closed) out.close();
      }
    },
    cancel() {
      closed = true;
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "private, no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
