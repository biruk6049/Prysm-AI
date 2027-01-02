import { fetch, EnvHttpProxyAgent } from "undici";

import { signalFormat } from "../signal/analysis";
const dispatcher = new EnvHttpProxyAgent();
type Output = {
  type: string;
  role?: string;
  content?: { type: string; text?: string }[];
};
export async function openAI(
  question: string,
  record: string,
  signal?: AbortSignal,
  history: { role: "user" | "assistant"; content: string }[] = [],
  format = signalFormat,
) {
  const key = process.env.OPENAI_API_KEY?.trim()
    .replace(/,$/, "")
    .trim()
    .replace(/^['"]|['"]$/g, "");
  if (!key) throw Error("OpenAI is not configured");
  const res = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    dispatcher,
    redirect: "error",
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL?.trim() || "gpt-4.1-mini",
      instructions: format.instructions,
      input: [
        ...history.map((m) => ({ role: m.role, content: m.content })),
        { role: "user", content: JSON.stringify({ record, question }) },
      ],
      store: false,
      text: { format: { type: "json_schema", name: "analysis", strict: true, schema: format.schema } },
      max_output_tokens: format.tokens,
    }),
    signal: AbortSignal.any([
      AbortSignal.timeout(24000),
      ...(signal ? [signal] : []),
    ]),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as {
      error?: { code?: string; type?: string; message?: string };
    } | null;
    const code = body?.error?.code || body?.error?.type || "";
    const msg =
      code === "credit_balance_exhausted" || code === "insufficient_quota"
        ? "OpenAI API credits are exhausted. Add credits at platform.openai.com/settings/organization/billing or switch to another AI provider."
        : res.status === 429
          ? "OpenAI rate limit reached. Please retry in a moment."
          : res.status === 401
            ? "OpenAI API key was rejected (401). Check OPENAI_API_KEY in .env.local."
            : "OpenAI request failed (" + res.status + ")";
    const err = new Error(msg) as Error & { publicMessage?: string };
    err.publicMessage = msg;
    throw err;
  }
  const data = (await res.json()) as { status: string; output?: Output[] };
  if (data.status !== "completed" || !Array.isArray(data.output))
    throw Error("Incomplete OpenAI response");
  const text = data.output
    .filter((item) => item.type === "message" && item.role === "assistant")
    .flatMap((item) => item.content || [])
    .filter((c) => c.type === "output_text" && typeof c.text === "string")
    .map((c) => c.text)
    .join(" ")
    .trim();
  return text;
}
