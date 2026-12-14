#!/usr/bin/env node
/**
 * One command and ONE port for the whole Udaan system (website + admin panel + API):
 *
 *   npm run dev     → everything on http://localhost:3000      (WEB_PORT)
 *   npm start       → everything on http://127.0.0.1:4045      (WEB_PORT, production)
 *
 * WEB_PORT is the ONLY port you set. A small gateway listens on it: /api/* goes to the API,
 * everything else to the website. The website (Next.js) and the API each get a free internal
 * port picked automatically at start, on 127.0.0.1 only — never opened to the outside and
 * nothing to configure. (Next.js also refuses some ports such as 4045, so it can't listen there itself.)
 *
 * Both parts run side by side; their output is prefixed with [web] / [api].
 * If one part crashes it is restarted after a few seconds — the other keeps running.
 * Ctrl+C (or `pm2 stop`) stops both.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SERVER = join(ROOT, "server");
const mode = process.argv[2] === "start" ? "start" : "dev";
const node = process.execPath;

const nextBin = join(ROOT, "node_modules", "next", "dist", "bin", "next");
const tsxBin = join(ROOT, "node_modules", "tsx", "dist", "cli.mjs"); // one node_modules for everything

const webPort = process.env.WEB_PORT || (mode === "dev" ? "3000" : "4045");
/** A free port on 127.0.0.1, chosen by the operating system. */
function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.unref();
    s.on("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(String(port)));
    });
  });
}
// Internal ports (127.0.0.1 only), picked once at start; the gateway listens on webPort.
const nextPort = process.env.NEXT_INTERNAL_PORT || (await freePort());
const apiPort = process.env.API_INTERNAL_PORT || (await freePort());
// Dev: all interfaces, IPv4 + IPv6 ("::" — on Windows "localhost" is ::1 first);
// production: localhost only (behind Nginx).
const host = process.env.WEB_HOST || (mode === "dev" ? "::" : "127.0.0.1");
const publicUrl = `http://localhost:${webPort}`;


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
    hint: mode === "dev" ? "Run `npm install` in the project folder." : "Run `npm run build` first.",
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
    ...(part.name === "api" ? { GATEWAY_URL: publicUrl, API_HOST: "127.0.0.1", API_INTERNAL_PORT: apiPort } : {}),
    // website: server-side data loading goes straight to the API (no extra hop through the gateway)
    ...(part.name === "web" ? { API_INTERNAL_URL: `http://127.0.0.1:${apiPort}/api/v1` } : {}),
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
    // Only abort the upstream request if the client went away early — never after a normal finish
    // (the upstream socket may already be serving another request from the keep-alive pool).
    res.on("close", () => {
      if (!res.writableFinished) upstream.destroy();
    });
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
  // Keep idle connections open longer than clients/Nginx reuse them (avoids "connection reset" races).
  gateway.keepAliveTimeout = 65_000;
  gateway.headersTimeout = 66_000;
  const announce = () => console.log(`\n  Udaan is running on ${publicUrl}   (website · /admin · /api)\n`);
  gateway.on("error", (err) => {
    // No IPv6 on this machine: fall back to IPv4 only.
    if (host === "::" && (err.code === "EAFNOSUPPORT" || err.code === "EADDRNOTAVAIL")) {
      gateway.listen(Number(webPort), "0.0.0.0");
      return;
    }
    console.error(`✗ Can't listen on port ${webPort} — ${err.message}`);
    process.exit(1);
  });
  gateway.once("listening", announce);
  gateway.listen(Number(webPort), host);
  return gateway;
}

startGateway();
parts.forEach(run);
