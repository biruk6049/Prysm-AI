import assert from "node:assert/strict";
import { parseEnv } from "node:util";
import { publicConfig, envWithConfig } from "../scripts/setup-firebase.mjs";
const id = "prysm-fixture";
const web = {
  projectId: id,
  authDomain: id + ".firebaseapp.com",
  appId: "1:123:web:abcd",
  apiKey: "AIza" + "x".repeat(35),
};
const config = publicConfig(id, {
  ...web,
  privateKey: "do not export",
  supportEmail: "do not export",
});
assert.deepEqual(web, config);
for (const key of Object.keys(web))
  assert.throws(() => publicConfig(id, { ...web, [key]: "wrong" }));
for (const content of [
  "",
  "OTHER=value\n",
  "FIREBASE_APP_ID=\r\n# test\r\nOTHER=value\r\nFIREBASE_WEB_API_KEY=\r\n",
  "export FIREBASE_APP_ID=\nOTHER=value",
]) {
  const saved = envWithConfig(content, config);
  assert.equal(envWithConfig(saved, config), saved);
  const changes = parseEnv(saved);
  assert.equal(changes.OTHER, parseEnv(content).OTHER);
  assert.equal(changes.FIREBASE_PROJECT_ID, id);
  assert.equal(changes.FIREBASE_WEB_API_KEY, web.apiKey);
  assert.equal(changes.FIREBASE_APP_ID, web.appId);
}
assert.throws(() =>
  envWithConfig("FIREBASE_PROJECT_ID=another-project", config),
);
assert.throws(() =>
  envWithConfig("FIREBASE_APP_ID=\nFIREBASE_APP_ID=", config),
);
console.log(
  "Firebase web config validation, public export, repeat runs and environment protection passed.",
);
