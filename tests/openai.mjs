// Offline Responses API contract and error handling. No access to a live key.
import assert from "node:assert/strict";
import { mock } from "node:test";
import { MockAgent, EnvHttpProxyAgent } from "undici";
const agent = new MockAgent();
agent.disableNetConnect();
mock.method(
  EnvHttpProxyAgent.prototype,
  "dispatch",
  agent.dispatch.bind(agent),
);
process.env.OPENAI_API_KEY = "offline-fixture";
process.env.OPENAI_MODEL = "fixture-model";
const { openAI } = await import("../lib/ai/openai.ts");
const api = agent.get("https://api.openai.com");
const request = () =>
  api.intercept({
    path: "/v1/responses",
    method: "POST",
    headers: { authorization: "Bearer offline-fixture" },
  });
request().reply(200, async ({ body }) => {
  if (typeof body !== "string") {
    const chunks = [];
    for await (const x of body) chunks.push(Buffer.from(x));
    body = Buffer.concat(chunks).toString();
  }
  const data = JSON.parse(body);
  assert.equal(data.store, false);
  assert.equal(data.model, "fixture-model");
  assert.equal(data.text.format.type, "json_schema");
  assert.equal(data.text.format.strict, true);
  assert.deepEqual(data.text.format.schema.required, ["signal", "explanation"]);
  assert.equal(data.input.length, 1);
  assert.equal(data.input[0].role, "user");
  assert.deepEqual(JSON.parse(data.input[0].content), {
    record: "Close $20",
    question: "Closing price?",
  });
  assert(!body.includes("offline-fixture"));
  return {
    status: "completed",
    output: [
      {
        type: "message",
        role: "assistant",
        content: [{ type: "output_text", text: "The close was $20." }],
      },
    ],
  };
});
assert.equal(await openAI("Closing price?", "Close $20"), "The close was $20.");
request().reply(429, { error: { message: "do not repeat this" } });
await assert.rejects(
  openAI("Price?", "Close $20"),
  /^Error: OpenAI rate limit reached\. Please retry in a moment\.$/,
);
request().reply(200, { status: "incomplete", output: [] });
await assert.rejects(openAI("Price?", "Close $20"), /Incomplete/);
agent.assertNoPendingInterceptors();
await agent.close();
console.log(
  "OpenAI request format, grounding input and safe failure handling passed.",
);
