import test from "node:test";
import assert from "node:assert/strict";
import { change, defaults, preferences } from "../lib/settings/schema";
import { safePath } from "../lib/paths";

test("settings only accept bounded preferences and an integer revision", () => {
  assert.equal(preferences.parse(defaults).analytics, false);
  assert.equal(defaults.shareScorecard, false);
  for (const extra of [{ owner: "other" }, { plan: "Elite" }, { riskPercent: -1 },
    { riskPercent: 101 }, { timezone: "Mars/Noon" }, { quietStart: "24:01" },
    { language: "unknown" }, { displayName: "a".repeat(37) }, { maxPositions: 1.5 }]) {
    assert.equal(preferences.safeParse({ ...defaults, ...extra }).success, false);
  }
  assert.ok(change.safeParse({ revision: 0, preferences: defaults }).success);
  for (const extra of [{ revision: -1 }, { revision: 1.2 }, { owner: "abc" }])
    assert.ok(!change.safeParse({ revision: 0, preferences: defaults, ...extra }).success);
});

test("settings redirects are restricted to the authenticated route", () => {
  assert.equal(safePath("/settings"), "/settings");
  for (const path of ["//example.com/settings", "/settings//example.com", "/settings?next=https://example.com"])
    assert.equal(safePath(path), "/app");
});
