// Run from the Prysm folder with Node 24. Only the Firebase CLI handles sign-in.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { parseEnv } from "node:util";
import { fileURLToPath } from "node:url";

const preview = "81189c5e184c8191a9ca48c254ffe6f3--3000--preview.chatgpt.site";
const stateFile = ".prysm-firebase-id";
const envFile = ".env.local";
const read = (file) => readFileSync(file, "utf8");
const validProject = /^prysm-portal-[a-f0-9]{12}$/;
function save(file, contents) {
  const tmp = file + "." + randomBytes(8).toString("hex") + ".tmp";
  writeFileSync(tmp, contents, { mode: 0o600, flag: "wx" });
  renameSync(tmp, file);
}
export function publicConfig(projectId, data) {
  if (
    !data ||
    data.projectId !== projectId ||
    data.authDomain !== projectId + ".firebaseapp.com" ||
    !/^AIza[\w-]{35}$/.test(data.apiKey) ||
    !/^1:\d+:web:[a-f0-9]+$/i.test(data.appId)
  )
    throw new Error(
      "Firebase returned an incomplete or mismatched web registration.",
    );
  return {
    projectId,
    appId: data.appId,
    apiKey: data.apiKey,
    authDomain: data.authDomain,
  };
}
export function envWithConfig(content, config) {
  const values = {
    FIREBASE_PROJECT_ID: config.projectId,
    FIREBASE_APP_ID: config.appId,
    FIREBASE_WEB_API_KEY: config.apiKey,
  };
  const current = parseEnv(content);
  for (const [name, value] of Object.entries(values)) {
    if (current[name] && current[name] !== value)
      throw new Error(
        "An existing Firebase configuration differs. No local settings were replaced.",
      );
    const key = new RegExp("^\\s*(?:export\\s+)?" + name + "\\s*=", "gm");
    const hits = [...content.matchAll(key)];
    if (hits.length > 1)
      throw new Error("Remove duplicate " + name + " entries first.");
    if (hits.length) {
      if (!current[name])
        content = content.replace(
          new RegExp("^[ \\t]*(?:export[ \\t]+)?" + name + "[ \\t]*=.*$", "m"),
          name + "=" + value,
        );
    } else content = content.trimEnd() + "\n" + name + "=" + value + "\n";
  }
  const result = parseEnv(content);
  if (!Object.entries(values).every(([name, value]) => result[name] === value))
    throw new Error(
      "Please check the format of .env.local before trying again.",
    );
  return content;
}
function runCLI(cwd, args, mode = "json") {
  const windows = process.platform === "win32";
  if (!args.every((arg) => /^[\w.:-]+$/.test(arg)))
    throw new Error("Invalid CLI argument.");
  const interactive = mode === "interactive";
  const result = spawnSync(
    windows ? "npx.cmd" : "npx",
    [
      "-y",
      "firebase-tools@latest",
      ...args,
      ...(mode === "json" ? ["--json", "--non-interactive"] : []),
    ],
    {
      cwd,
      encoding: "utf8",
      shell: windows,
      stdio: interactive ? "inherit" : ["ignore", "pipe", "inherit"],
      env: { ...process.env, NO_COLOR: "1", NO_UPDATE_NOTIFIER: "1" },
      maxBuffer: 8 * 1024 * 1024,
    },
  );
  if (interactive && result.status === 0) return;
  if (mode === "text" && result.status === 0) return result.stdout;
  let report;
  try {
    report = JSON.parse(result.stdout);
  } catch {}
  if (result.status !== 0 || report?.status !== "success")
    throw new Error(
      "Firebase CLI could not finish " +
        args[0] +
        ". " +
        (report?.error ||
          "Check Node, network access and your account permissions. Please rerun from this same directory."),
    );
  return report.result;
}
async function confirm(text) {
  const ui = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const reply = await ui.question(text + " [y/N] ");
    if (!/^y(es)?$/i.test(reply.trim())) throw new Error("Setup stopped.");
  } finally {
    ui.close();
  }
}
async function domains(config, origin) {
  const required = [...new Set([new URL(origin).hostname, preview])];
  const consoleURL =
    "https://console.firebase.google.com/project/" +
    config.projectId +
    "/authentication/settings";
  let approved;
  try {
    const response = await fetch(
      "https://identitytoolkit.googleapis.com/v1/projects?key=" + config.apiKey,
      { signal: AbortSignal.timeout(12000), redirect: "error" },
    );
    if (response.ok) approved = (await response.json()).authorizedDomains;
  } catch {}
  const missing = required.filter((host) => !approved?.includes(host));
  if (missing.length) {
    console.log(
      "\n" +
        (approved
          ? "Missing authorized domains."
          : "Firebase domains could not be verified.") +
        " Check Authorized domains under Authentication → Settings. Add only the exact hosts you intend to use.\n" +
        consoleURL +
        "\n" +
        missing.join("\n"),
    );
    console.log("Run npm run setup:firebase -- --check to check again.");
    process.exitCode = 2;
  } else
    console.log(
      "Firebase lists the preview and local app hosts as authorized.",
    );
}
async function main() {
  const env = existsSync(envFile) ? read(envFile) : read(".env.example");
  const local = parseEnv(env);
  const origin = local.PRYSM_ORIGIN || "http://localhost:3000";
  if (process.argv.includes("--check")) {
    if (!local.FIREBASE_PROJECT_ID) throw new Error("No project configured.");
    return domains(
      publicConfig(local.FIREBASE_PROJECT_ID, {
        projectId: local.FIREBASE_PROJECT_ID,
        appId: local.FIREBASE_APP_ID,
        apiKey: local.FIREBASE_WEB_API_KEY,
        authDomain: local.FIREBASE_PROJECT_ID + ".firebaseapp.com",
      }),
      origin,
    );
  }
  if (!process.stdin.isTTY)
    throw new Error("Use an interactive terminal on your own computer.");
  const previous = existsSync(stateFile);
  const project = previous
    ? read(stateFile).trim()
    : "prysm-portal-" + randomBytes(6).toString("hex");
  if (!validProject.test(project)) throw new Error("Invalid saved project ID.");
  if (local.FIREBASE_PROJECT_ID && local.FIREBASE_PROJECT_ID !== project)
    throw new Error(
      "This folder already points to a different project. No changes made.",
    );
  const dir = mkdtempSync(join(tmpdir(), "prysm-auth-"));
  try {
    const cli = (args, mode) => runCLI(dir, args, mode);
    console.log(
      "Prysm uses Google and email/password authentication. This setup does not link billing or publish the website.",
    );
    const owner = () =>
      cli(["login:list"], "text").match(/Logged in as\s+([^\s]+@[^\s]+)/)?.[1];
    let email = owner();
    if (!email) {
      cli(["login"], "interactive");
      email = owner();
    }
    if (!email)
      throw new Error("No authorized Firebase CLI account was found.");
    const existing =
      previous &&
      (cli(["projects:list"]) || []).some((p) => p.projectId === project);
    console.log(
      (existing ? "Resume" : "Create") +
        " Prysm project " +
        project +
        " on " +
        email +
        ". Google may display this address as the support contact.",
    );
    console.log("Prysm preview host: " + preview);
    await confirm(
      "Continue with this account, support address and preview host?",
    );
    if (!previous)
      writeFileSync(stateFile, project + "\n", { flag: "wx", mode: 0o600 });
    if (!existing) {
      console.log("Creating the free Firebase project…");
      cli(["projects:create", project, "--display-name", "Prysm"]);
    }
    const googleSignIn = {
      oAuthBrandDisplayName: "Prysm",
      supportEmail: email,
      authorizedRedirectUris: [
        "https://" + project + ".firebaseapp.com/__/auth/handler",
      ],
    };
    save(
      join(dir, "firebase.json"),
      JSON.stringify({
        auth: { providers: { emailPassword: true, googleSignIn } },
      }),
    );
    console.log(
      "Registering the web app and enabling Google and email/password…",
    );
    cli(["deploy", "--only", "auth", "--project", project]);
    const sdk = cli(["apps:sdkconfig", "WEB", "--project", project]);
    const config = publicConfig(project, sdk.sdkConfig);
    const next = envWithConfig(env, config);
    if (existsSync(envFile) && read(envFile) !== env)
      throw new Error("Settings changed during setup. Rerun to save.");
    save(envFile, next);
    save("prysm-firebase-web.json", JSON.stringify(config, null, 2) + "\n");
    console.log(
      "Saved .env.local and prysm-firebase-web.json. Only the JSON file contains the public web configuration by itself. Keep .env.local private.",
    );
    await domains(config, origin);
    console.log(
      "Restart Prysm, then test Google and email verification in a full browser tab. The cloud preview needs the public web configuration separately.",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url))
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
