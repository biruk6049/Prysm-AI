import { fetch, EnvHttpProxyAgent } from "undici";
import { signalFormat } from "../signal/analysis";
import type { ChatTurn } from "./nvidia";

const dispatcher = new EnvHttpProxyAgent();
export async function claude(question: string, record: string, signal: AbortSignal, history: ChatTurn[], format = signalFormat) {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    dispatcher, method: "POST", redirect: "error",
    headers: {
      "content-type": "application/json", "anthropic-version": "2023-06-01",
      "x-api-key": process.env.ANTHROPIC_API_KEY!,
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-haiku-4-5-20251001",
      max_tokens: format.tokens, system: format.instructions,
      messages: [...history, { role: "user", content: JSON.stringify({ record, question }) }],
      tools: [{ name: "record_analysis", description: "Return the requested market analysis.", input_schema: format.schema }],
      tool_choice: { type: "tool", name: "record_analysis", disable_parallel_tool_use: true },
    }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(35000)]),
  });
  if (!response.ok) throw Error(`Claude request failed (${response.status})`);
  const data = await response.json() as { content?: { type: string; name?: string; input?: unknown }[] };
  const tool = data.content?.find(t => t.type === "tool_use" && t.name === "record_analysis");
  return JSON.stringify(tool?.input ?? null);
}
