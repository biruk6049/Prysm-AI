// Integration check for the compiled app. This always starts its own loopback server.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const origin = "http://127.0.0.1:3462";

test("compiled pages use per-response nonces and private data is not cached", {timeout: 90000}, async t => {
  const server = spawn(process.execPath, [
    require.resolve("next/dist/bin/next"), "start", "--hostname", "127.0.0.1", "--port", "3462",
  ], {
    env: { ...process.env, PRYSM_ORIGIN: origin, NODE_ENV: "production", NO_COLOR: "1" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  t.after(async () => {
    if (server.exitCode !== null || server.signalCode) return;
    const stopped = once(server, "exit");
    server.kill();
    await stopped;
  });
  await new Promise((resolve, reject) => {
    let output = "";
    server.once("error", reject);
    server.once("exit", () => reject(Error("Local Next server exited before startup")));
    server.stdout.on("data", chunk => {
      output += chunk;
      if (/Ready in/.test(output)) resolve();
    });
  });

  async function get(path, status) {
    const response = await fetch(origin + path, { redirect: "manual", signal: AbortSignal.timeout(15000) });
    assert.equal(response.status, status, path);
    const h = response.headers;
    assert.equal(h.get("x-content-type-options"), "nosniff");
    assert.equal(h.get("x-frame-options"), "DENY");
    assert.equal(h.has("x-powered-by"), false);
    assert.equal(h.has("x-nonce"), false);
    assert.equal(h.get("cross-origin-opener-policy"), "same-origin-allow-popups");
    assert.match(h.get("permissions-policy") ?? "", /camera=\(\)/);
    assert.match(h.get("cache-control") ?? "", /no-store/, path);
    return response;
  }
  const nonces = new Set();
  for (const path of ["/docs", "/docs", "/login"]) {
    const response = await get(path, 200);
    const policy = response.headers.get("content-security-policy") ?? "";
    assert.match(policy, /frame-ancestors 'none'/);
    const nonce = policy.match(/'nonce-([^']+)'/)?.[1];
    assert.ok(nonce && !nonces.has(nonce));
    nonces.add(nonce);
    const html = await response.text();
    const scripts = [...html.matchAll(/<script\b[^>]*>/gi)].map(m => m[0]);
    assert.ok(scripts.length >= 2);
    for (const tag of scripts.filter(s => !s.includes('type="application/ld+json"')))
      assert.ok(tag.includes(`nonce="${nonce}"`), `${path}: script nonce must match document policy`);
  }
  for (const path of ["/api/settings", "/api/alerts", "/api/forex"]) {
    const response = await get(path, 401);
    assert.equal(response.headers.get("cross-origin-resource-policy"), "same-origin");
    await response.body?.cancel();
  }
  const redirect = await get("/app", 307);
  assert.equal(new URL(redirect.headers.get("location"), origin).pathname, "/login");
  await redirect.body?.cancel();
});
