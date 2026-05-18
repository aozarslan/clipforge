/**
 * Structured logger.
 *
 * In development: human-readable coloured output.
 * In production : JSON lines — easy to parse in Datadog / Loki / Vercel logs.
 *
 * Usage:
 *   import { log } from "@/lib/logger";
 *   log.info("upload.complete", { projectId, fileKey, userId });
 *   log.error("worker.failed", err, { jobId });
 */

type Level = "debug" | "info" | "warn" | "error";
type Meta = Record<string, unknown>;

const IS_PROD = process.env.NODE_ENV === "production";
const IS_TEST = process.env.NODE_ENV === "test";

// Colour codes for development output
const COLOURS: Record<Level, string> = {
  debug: "\x1b[90m", // grey
  info:  "\x1b[36m", // cyan
  warn:  "\x1b[33m", // yellow
  error: "\x1b[31m", // red
};
const RESET = "\x1b[0m";

function write(level: Level, event: string, meta?: Meta, err?: unknown) {
  if (IS_TEST) return;

  const ts = new Date().toISOString();

  if (IS_PROD) {
    // JSON structured log — one line, easy to grep
    const entry: Record<string, unknown> = {
      ts,
      level,
      event,
      ...meta,
    };

    if (err instanceof Error) {
      entry.error = err.message;
      entry.stack = err.stack;
    } else if (err !== undefined) {
      entry.error = String(err);
    }

    // eslint-disable-next-line no-console
    const fn = level === "error" ? console.error : level === "warn" ? console.warn : console.log;
    fn(JSON.stringify(entry));
  } else {
    // Human-readable dev output
    const colour = COLOURS[level];
    const prefix = `${colour}[${level.toUpperCase().padEnd(5)}]${RESET} ${ts} ${colour}${event}${RESET}`;
    const metaStr = meta && Object.keys(meta).length ? " " + JSON.stringify(meta) : "";
    const errStr = err instanceof Error
      ? `\n  ${COLOURS.error}${err.message}${RESET}\n  ${err.stack?.split("\n").slice(1, 4).join("\n  ") ?? ""}`
      : err !== undefined
      ? ` ${String(err)}`
      : "";

    // eslint-disable-next-line no-console
    const fn = level === "error" ? console.error : level === "warn" ? console.warn : console.log;
    fn(`${prefix}${metaStr}${errStr}`);
  }
}

export const log = {
  debug: (event: string, meta?: Meta) => write("debug", event, meta),
  info:  (event: string, meta?: Meta) => write("info", event, meta),
  warn:  (event: string, meta?: Meta) => write("warn", event, meta),
  error: (event: string, err: unknown, meta?: Meta) => write("error", event, meta, err),
} as const;

// Convenience: time an async operation and log duration
export async function withTiming<T>(
  label: string,
  fn: () => Promise<T>,
  meta?: Meta
): Promise<T> {
  const start = Date.now();
  try {
    const result = await fn();
    log.info(label, { ...meta, durationMs: Date.now() - start });
    return result;
  } catch (err) {
    log.error(label, err, { ...meta, durationMs: Date.now() - start });
    throw err;
  }
}
