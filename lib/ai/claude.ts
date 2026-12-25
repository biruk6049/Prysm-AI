import { fetch, EnvHttpProxyAgent } from "undici";
const dispatcher = new EnvHttpProxyAgent();
const system =
  "You are Prysm, a financial literacy tutor. Use only the market record returned by the tool. Answer factual questions in one to three plain sentences. Copy figures exactly. Acknowledge missing data and uncertainty. Never give trading advice, forecasts, instructions, targets, scenarios, recommendations or promises.";
export async function claude(question: string, record: string) {
  const messages: any[] = [{ role: "user", content: question }];
  async function invoke(first: boolean) {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      dispatcher,
      method: "POST",
      headers: {
        "content-type": "application/json",
        "anthropic-version": "2023-06-01",
        "x-api-key": process.env.ANTHROPIC_API_KEY!,
      },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || "claude-haiku-4-5-20251001",
        max_tokens: 220,
        system,
        messages,
        tools: [
          {
            name: "get_market_record",
            description:
              "Return the selected quote or historical session and candle facts. The server enforces the selected time and symbol.",
            input_schema: {
              type: "object",
              properties: {},
              additionalProperties: false,
            },
          },
        ],
        tool_choice: first
          ? { type: "tool", name: "get_market_record" }
          : { type: "none" },
      }),
      signal: AbortSignal.timeout(25000),
    });
    if (!response.ok) throw Error("Claude request failed");
    return ((await response.json()) as any).content;
  }
  const turn = await invoke(true);
  const tool = turn.find(
    (v: any) => v.type === "tool_use" && v.name === "get_market_record",
  );
  if (!tool) throw Error("No source requested");
  messages.push(
    { role: "assistant", content: turn },
    {
      role: "user",
      content: [{ type: "tool_result", tool_use_id: tool.id, content: record }],
    },
  );
  const result = await invoke(false);
  return result
    .filter((v: any) => v.type === "text")
    .map((v: any) => v.text)
    .join(" ")
    .trim() as string;
}
