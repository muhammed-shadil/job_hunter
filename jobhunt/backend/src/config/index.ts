import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const here = path.dirname(fileURLToPath(import.meta.url));
/** Project root (jobhunt/): three levels above both src/config and dist/config. */
export const ROOT = path.resolve(here, "../../..");
dotenv.config({ path: path.join(ROOT, ".env"), quiet: true });

const STORAGE = process.env.JOBHUNT_STORAGE ? path.resolve(process.env.JOBHUNT_STORAGE) : path.join(ROOT, "storage");

export const paths = {
  storage: STORAGE,
  database: path.join(STORAGE, "database"),
  dbFile: path.join(STORAGE, "database", "jobhunt.db"),
  resumes: path.join(STORAGE, "resumes"),
  backups: path.join(STORAGE, "backups"),
  exports: path.join(STORAGE, "exports"),
  logs: path.join(STORAGE, "logs"),
  secrets: path.join(STORAGE, "secrets.json"),
  frontendDist: path.join(ROOT, "frontend", "dist"),
  backendDir: path.join(ROOT, "backend"),
};
for (const dir of [paths.database, paths.resumes, paths.backups, paths.exports, paths.logs]) {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
}

const num = (value: string | undefined, fallback: number) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export const config = {
  host: process.env.BACKEND_HOST || "127.0.0.1",
  port: num(process.env.BACKEND_PORT, 5000),
  frontendPort: num(process.env.FRONTEND_PORT, 5173),
  maxResumeBytes: num(process.env.MAX_RESUME_SIZE_MB, 10) * 1024 * 1024,
  databaseUrl: `file:${paths.dbFile.replace(/\\/g, "/")}`,
};
