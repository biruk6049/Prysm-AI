import { fetch, EnvHttpProxyAgent } from "undici";
import { signalFormat } from "../signal/analysis";

export type ChatTurn = { role: "user" | "assistant"; content: string };
const dispatcher = new EnvHttpProxyAgent();

function nvidiaKey() {
  return (process.env.NVIDIA_API_KEY || process.env.nvidia_api_key)?.trim()
    .replace(/,$/, "").trim().replace(/^['"]|['"]$/g, "");
}

export function hasNvidia() {
  return !!nvidiaKey();
}

export async function nvidia(
  question: string, record: string, signal?: AbortSignal, history: ChatTurn[] = [], image?: string,
  format = signalFormat,
) {
  const key = nvidiaKey();
  if (!key) throw Error("NVIDIA NIM is not configured");
  const text = JSON.stringify({ record, question });
  const content = image ? [
    { type: "text", text }, { type: "image_url", image_url: { url: image } },
  ] : text;
  const res = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
    method: "POST", dispatcher, redirect: "error",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.NVIDIA_MODEL?.trim() || process.env.nvidia_model?.trim() ||
        "nvidia/nemotron-3.5-super-vl-120b-a12b",
      messages: [{ role: "system", content: format.instructions }, ...history, { role: "user", content }],
      response_format: { type: "json_schema", json_schema: { name: "analysis", strict: true, schema: format.schema } },
      max_tokens: format.tokens, temperature: 0.15, chat_template_kwargs: { enable_thinking: false },
    }),
    signal: AbortSignal.any([AbortSignal.timeout(45000), ...(signal ? [signal] : [])]),
  });
  if (!res.ok) throw Error(`NVIDIA request failed (${res.status})`);
  const data = await res.json() as { choices?: { message?: { content?: string } }[] };
  return data.choices?.[0]?.message?.content || "";
}
