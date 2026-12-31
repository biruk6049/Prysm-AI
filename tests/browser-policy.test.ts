import assert from "node:assert/strict";
import test from "node:test";
import { documentPolicy } from "../lib/browser-policy";
import { NextRequest } from "next/server";
import { proxy } from "../proxy";

test("production HTML uses unique nonces, disallows script attributes, embedding and plugins", () => {
  const { csp, nonce } = documentPolicy(false, "example-project");
  assert.notEqual(documentPolicy(false).nonce, nonce);
  assert.equal(Buffer.from(nonce, "base64").length, 24);
  const directives = csp.split("; ");
  const scripts = directives.find(d => d.startsWith("script-src "))!;
  assert.ok(scripts.includes(`'nonce-${nonce}'`));
  assert.match(scripts, /'strict-dynamic'/);
  assert.doesNotMatch(scripts, /unsafe-inline|unsafe-eval/);
  for (const key of ["frame-ancestors", "object-src", "base-uri", "script-src-attr"])
    assert.ok(directives.includes(`${key} 'none'`));
  assert.ok(directives.includes("form-action 'self'"));
  assert.match(csp, /https:\/\/example-project\.firebaseapp\.com/);
  assert.doesNotMatch(documentPolicy(false).csp, /firebaseapp\.com| ws:| wss:/);
  assert.match(documentPolicy(true).csp, /'unsafe-eval'/);
});

test("document proxy forwards the same CSP to Next and the browser and preserves private redirects", async () => {
  const get = (path: string) => proxy(new NextRequest("http://localhost:3000" + path, {
    headers: { host: "localhost:3000" },
  }));
  for (const path of ["/", "/login", "/docs", "/pricing"]) {
    const {headers,status} = await get(path);
    assert.equal(status,200);
    const csp = headers.get("content-security-policy");
    assert.ok(csp);
    assert.equal(headers.get("x-middleware-request-content-security-policy"), csp);
    const nonce = headers.get("x-middleware-request-x-nonce");
    assert.ok(nonce && csp.includes(`'nonce-${nonce}'`));
    assert.equal(headers.get("cache-control"), "private, no-store");
  }
  for (const path of ["/app", "/app/markets/EUR-USD", "/settings", "/reset-password", "/onboarding"]) {
    const response = await get(path);
    assert.equal(response.status,307);
    const url = new URL(response.headers.get("location")!);
    assert.equal(url.pathname,"/login");
    assert.equal(url.searchParams.get("next"),path);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
  }
});
