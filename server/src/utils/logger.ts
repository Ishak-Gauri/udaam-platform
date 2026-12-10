import { isProd } from "../config/env.js";

type Level = "debug" | "info" | "warn" | "error";
type Meta = Record<string, unknown>;

// Keys whose values are never written to logs.
const REDACT = /pass(word)?|token|secret|authorization|cookie/i;

function redact(meta?: Meta): Meta | undefined {
  if (!meta) return undefined;
  const out: Meta = {};
  for (const [k, v] of Object.entries(meta)) {
    if (REDACT.test(k)) out[k] = "[redacted]";
    else if (v instanceof Error) out[k] = { name: v.name, message: v.message, stack: isProd ? undefined : v.stack };
    else out[k] = v;
  }
  return out;
}

function write(level: Level, msg: string, meta?: Meta) {
  if (level === "debug" && isProd) return;
  const safe = redact(meta);
  if (isProd) {
    // One JSON object per line, easy to ship to any log service.
    console[level === "debug" ? "log" : level](
      JSON.stringify({ time: new Date().toISOString(), level, msg, ...safe }),
    );
  } else {
    const time = new Date().toLocaleTimeString();
    console[level === "debug" ? "log" : level](`[${time}] ${level.toUpperCase()} ${msg}`, safe ?? "");
  }
}

export const logger = {
  debug: (msg: string, meta?: Meta) => write("debug", msg, meta),
  info: (msg: string, meta?: Meta) => write("info", msg, meta),
  warn: (msg: string, meta?: Meta) => write("warn", msg, meta),
  error: (msg: string, meta?: Meta) => write("error", msg, meta),
};
