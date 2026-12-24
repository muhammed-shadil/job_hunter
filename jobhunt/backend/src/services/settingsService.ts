import { prisma } from "../config/db.js";

const DEFAULTS = { timezone: "Asia/Kolkata", scheduleTime: "08:00", responseWaitDays: "7" };
export type SettingKey = keyof typeof DEFAULTS;

export async function getSettings(): Promise<Record<SettingKey, string>> {
  const rows = await prisma.appSetting.findMany();
  return { ...DEFAULTS, ...Object.fromEntries(rows.filter((r) => r.key in DEFAULTS).map((r) => [r.key, r.value])) };
}
export async function updateSettings(values: Partial<Record<SettingKey, string>>) {
  for (const [key, value] of Object.entries(values))
    if (value !== undefined) await prisma.appSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
  return getSettings();
}
