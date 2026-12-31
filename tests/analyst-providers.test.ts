import assert from "node:assert/strict";
import test from "node:test";
import { EnvHttpProxyAgent, MockAgent } from "undici";
import { claude } from "../lib/ai/claude";
import { nvidia } from "../lib/ai/nvidia";

async function payload(body: unknown) {
  if (typeof body === "string") return JSON.parse(body);
  const chunks = [];
  for await (const chunk of body as AsyncIterable<Uint8Array>) chunks.push(Buffer.from(chunk));
  return JSON.parse(Buffer.concat(chunks).toString());
}

test("NVIDIA vision and Claude enforce the same signal-first contract", async t => {
  const agent = new MockAgent();
  agent.disableNetConnect();
  t.mock.method(EnvHttpProxyAgent.prototype, "dispatch", agent.dispatch.bind(agent));
  const original = { nvidia: process.env.NVIDIA_API_KEY, claude: process.env.ANTHROPIC_API_KEY };
  process.env.NVIDIA_API_KEY = "offline";
  process.env.ANTHROPIC_API_KEY = "offline";
  t.after(async () => {
    if (original.nvidia) process.env.NVIDIA_API_KEY = original.nvidia;
    else delete process.env.NVIDIA_API_KEY;
    if (original.claude) process.env.ANTHROPIC_API_KEY = original.claude;
    else delete process.env.ANTHROPIC_API_KEY;
    await agent.close();
  });
  const output = { signal: { action: "WAIT" }, explanation: "Fixture" };
  const image = "data:image/png;base64,AA==";
  agent.get("https://integrate.api.nvidia.com")
    .intercept({ path: "/v1/chat/completions", method: "POST" })
    .reply(200, async ({ body }) => {
      const request = await payload(body);
      assert.equal(request.response_format.type, "json_schema");
      assert.deepEqual(request.response_format.json_schema.schema.required, ["signal", "explanation"]);
      assert.equal(request.messages.at(-1).content[1].image_url.url, image);
      return { choices: [{ message: { content: JSON.stringify(output) } }] };
    });
  agent.get("https://api.anthropic.com")
    .intercept({ path: "/v1/messages", method: "POST" })
    .reply(200, async ({ body }) => {
      const request = await payload(body);
      assert.equal(request.tool_choice.name, "record_analysis");
      assert.deepEqual(request.tools[0].input_schema.required, ["signal", "explanation"]);
      return { content: [{ type: "tool_use", name: "record_analysis", input: output }] };
    });
  const stop = new AbortController();
  assert.deepEqual(JSON.parse(await nvidia("Trend?", "BTC", stop.signal, [], image)), output);
  assert.deepEqual(JSON.parse(await claude("Trend?", "BTC", stop.signal, [])), output);
  agent.assertNoPendingInterceptors();
});
