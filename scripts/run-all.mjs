#!/usr/bin/env node
/**
 * One command and ONE port for the whole Udaan system (website + admin panel + API):
 *
 *   npm run dev     → everything on http://localhost:3000      (WEB_PORT)
 *   npm start       → everything on http://127.0.0.1:4045      (WEB_PORT, production)
 *
 * A small gateway listens on that port: /api/* goes to the API, everything else to the website.
 * The website (Next.js, NEXT_INTERNAL_PORT: 13000 dev / 14045 prod) and the API (PORT in
 * server/.env) only listen on 127.0.0.1 — they are never opened to the outside.
 * (Next.js also refuses some ports such as 4045, which is another reason for the gateway.)
 *
 * Both parts run side by side; their output is prefixed with [web] / [api].
 * If one part crashes it is restarted after a few seconds — the other keeps running.
 * Ctrl+C (or `pm2 stop`) stops both.
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SERVER = join(ROOT, "server");
const mode = process.argv[2] === "start" ? "start" : "dev";
const node = process.execPath;

const nextBin = join(ROOT, "node_modules", "next", "dist", "bin", "next");
const tsxBin = join(SERVER, "node_modules", "tsx", "dist", "cli.mjs");

const webPort = process.env.WEB_PORT || (mode === "dev" ? "3000" : "4045");
// Next.js listens here (internal); the gateway listens on webPort.
const nextPort = process.env.NEXT_INTERNAL_PORT || (mode === "dev" ? "13000" : "14045");
// Dev: listen on all interfaces like `next dev` does; production: localhost only (behind Nginx).
const host = process.env.WEB_HOST || (mode === "dev" ? "0.0.0.0" : "127.0.0.1");
const publicUrl = `http://localhost:${webPort}`;

/** API port = PORT in server/.env (default 5000, like the API itself). */
function apiPortFromEnv() {
  try {
    const m = readFileSync(join(SERVER, ".env"), "utf8").match(/^\s*PORT\s*=\s*"?(\d+)"?/m);
    return m ? m[1] : "5000";
  } catch {
    return "5000";
  }
}
const apiPort = apiPortFromEnv();

const parts = [
  {
    name: "web",
    color: "\x1b[36m",
    cwd: ROOT,
    args:
      mode === "dev"
        ? [nextBin, "dev", "-p", nextPort, "-H", "127.0.0.1"]
        : [nextBin, "start", "-p", nextPort, "-H", "127.0.0.1"],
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
    for (const line of lines) {
      // Next.js prints its internal address; the public one is the gateway's.
      if (part.name === "web" && /^\s*-\s*(Local|Network):/.test(line)) continue;
      target.write(`${part.color}[${part.name}]${RESET} ${line}\n`);
    }
  });
}

function run(part) {
  const env = {
    ...process.env,
    NODE_ENV: mode === "dev" ? "development" : "production",
    // API: internal only, announced at the public URL
    ...(part.name === "api" ? { GATEWAY_URL: publicUrl, API_HOST: "127.0.0.1" } : {}),
  };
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

// ---- Production gateway: one public port → API or website ----------------------
function startGateway() {
  const gateway = http.createServer((req, res) => {
    const url = req.url || "/";
    const toApi = url === "/api" || url.startsWith("/api/");
    const port = toApi ? apiPort : nextPort;
    // Keep X-Forwarded-For from Nginx as it is (the API trusts one proxy hop and reads the
    // client IP from it); only fill the headers when someone calls this port directly.
    const headers = { ...req.headers };
    headers["x-forwarded-for"] ??= req.socket.remoteAddress || "";
    headers["x-forwarded-proto"] ??= "http";
    if (req.headers.host) headers["x-forwarded-host"] ??= req.headers.host;

    const upstream = http.request(
      { host: "127.0.0.1", port, method: req.method, path: url, headers },
      (up) => {
        res.writeHead(up.statusCode || 502, up.headers);
        up.pipe(res);
      },
    );
    upstream.on("error", () => {
      if (!res.headersSent) res.writeHead(toApi ? 503 : 502, { "content-type": "text/plain; charset=utf-8" });
      res.end(toApi ? "The API is starting or unavailable. Try again in a moment." : "The website is starting. Try again in a moment.");
    });
    res.on("close", () => upstream.destroy());
    req.pipe(upstream);
  });
  // WebSockets (Next.js dev hot reload) — pass the raw connection through.
  gateway.on("upgrade", (req, socket, head) => {
    const url = req.url || "/";
    const port = Number(url === "/api" || url.startsWith("/api/") ? apiPort : nextPort);
    const upstream = net.connect(port, "127.0.0.1", () => {
      let raw = `${req.method} ${url} HTTP/${req.httpVersion}\r\n`;
      for (let i = 0; i < req.rawHeaders.length; i += 2) raw += `${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}\r\n`;
      upstream.write(raw + "\r\n");
      if (head?.length) upstream.write(head);
      socket.pipe(upstream).pipe(socket);
    });
    upstream.on("error", () => socket.destroy());
    socket.on("error", () => upstream.destroy());
  });
  gateway.on("error", (err) => {
    console.error(`✗ Can't listen on ${host}:${webPort} — ${err.message}`);
    process.exit(1);
  });
  gateway.listen(Number(webPort), host, () =>
    console.log(`\n  Udaan is running on ${publicUrl}   (website · /admin · /api)\n`),
  );
  return gateway;
}

startGateway();
parts.forEach(run);
