import { appendFile } from "node:fs";
import path from "node:path";
import { paths } from "../config/index.js";

function write(level: string, message: string, detail?: unknown) {
  const now = new Date().toISOString();
  const extra = detail === undefined ? "" : ` ${detail instanceof Error ? detail.stack : JSON.stringify(detail)}`;
  const line = `${now} ${level} ${message}${extra}`;
  if (process.env.VITEST) return;
  (level === "ERROR" ? console.error : console.log)(line);
  appendFile(path.join(paths.logs, `backend-${now.slice(0, 10)}.log`), `${line}\n`, () => {});
}

export const log = {
  info: (m: string, d?: unknown) => write("INFO", m, d),
  warn: (m: string, d?: unknown) => write("WARN", m, d),
  error: (m: string, d?: unknown) => write("ERROR", m, d),
};
