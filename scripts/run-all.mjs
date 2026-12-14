#!/usr/bin/env node
/**
 * One command for the whole Udaan system (website + admin panel + API):
 *
 *   npm run dev     → website on http://localhost:3000  +  API on PORT from server/.env (5000)
 *   npm start       → production: website on WEB_PORT (default 4046) + API (server/dist, PORT from server/.env)
 *
 * Both parts run side by side; their output is prefixed with [web] / [api].
 * If one part crashes it is restarted after a few seconds — the other keeps running.
 * Ctrl+C (or `pm2 stop`) stops both.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SERVER = join(ROOT, "server");
const mode = process.argv[2] === "start" ? "start" : "dev";
const node = process.execPath;

const nextBin = join(ROOT, "node_modules", "next", "dist", "bin", "next");
const tsxBin = join(SERVER, "node_modules", "tsx", "dist", "cli.mjs");

const webPort = process.env.WEB_PORT || (mode === "dev" ? "3000" : "4046");

const parts = [
  {
    name: "web",
    color: "\x1b[36m",
    cwd: ROOT,
    args:
      mode === "dev"
        ? [nextBin, "dev", "-p", webPort]
        : [nextBin, "start", "-p", webPort, "-H", process.env.WEB_HOST || "127.0.0.1"],
    need: nextBin,
    hint: "Run `npm install` in the project folder.",
  },
  {
    name: "api",
    color: "\x1b[33m",
    cwd: SERVER,
    args:
      mode === "dev"
        ? [tsxBin, "watch", "--env-file=.env", "src/server.ts"]
        : ["--env-file=.env", join(SERVER, "dist", "server.js")],
    need: mode === "dev" ? tsxBin : join(SERVER, "dist", "server.js"),
    hint: mode === "dev" ? "Run `npm install` (it also installs server/)." : "Run `npm run build` first.",
  },
];

if (!existsSync(join(SERVER, ".env"))) {
  console.error("✗ server/.env is missing. Copy server/.env.example to server/.env and fill it in.");
  process.exit(1);
}
for (const p of parts) {
  if (!existsSync(p.need)) {
    console.error(`✗ [${p.name}] not found: ${p.need}\n  ${p.hint}`);
    process.exit(1);
  }
}

const RESET = "\x1b[0m";
let stopping = false;
const children = new Map();

function pipe(stream, part, target) {
  let buf = "";
  stream.on("data", (chunk) => {
    buf += chunk.toString();
    const lines = buf.split(/\r?\n/);
    buf = lines.pop() ?? "";
    for (const line of lines) target.write(`${part.color}[${part.name}]${RESET} ${line}\n`);
  });
}

function run(part) {
  const env = { ...process.env, NODE_ENV: mode === "dev" ? "development" : "production" };
  const child = spawn(node, part.args, { cwd: part.cwd, env, stdio: ["ignore", "pipe", "pipe"] });
  children.set(part.name, child);
  pipe(child.stdout, part, process.stdout);
  pipe(child.stderr, part, process.stderr);
  child.on("exit", (code, signal) => {
    children.delete(part.name);
    if (stopping) return;
    console.error(`${part.color}[${part.name}]${RESET} stopped (${signal ?? `code ${code}`}) — restarting in 5 s…`);
    setTimeout(() => !stopping && run(part), 5000);
  });
}

function stop() {
  if (stopping) return;
  stopping = true;
  for (const child of children.values()) child.kill("SIGTERM");
  setTimeout(() => process.exit(0), 3000).unref();
  if (children.size === 0) process.exit(0);
  let left = children.size;
  for (const child of children.values()) child.on("exit", () => --left === 0 && process.exit(0));
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

console.log(`Udaan (${mode}) — website :${webPort}  ·  API: PORT from server/.env`);
parts.forEach(run);
