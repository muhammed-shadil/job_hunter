import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { paths } from "./index.js";

type SecretMap = Record<string, string>;

function readFile(): SecretMap {
  if (!existsSync(paths.secrets)) return {};
  try {
    return JSON.parse(readFileSync(paths.secrets, "utf8")) as SecretMap;
  } catch {
    throw new Error("storage/secrets.json is not valid JSON. Fix or delete it.");
  }
}

/** Keys saved from the UI win over .env values. */
export const getSecret = (name: string): string | undefined => readFile()[name] || process.env[name] || undefined;

export function setSecrets(values: Record<string, string | null>) {
  const current = readFile();
  for (const [key, value] of Object.entries(values)) {
    if (value) current[key] = value.trim();
    else delete current[key];
  }
  writeFileSync(paths.secrets, JSON.stringify(current, null, 2), { mode: 0o600 });
}
