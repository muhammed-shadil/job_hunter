import { dayjs } from "../utils/dates.js";

export const FREQUENCIES = ["DAILY", "TWICE_DAILY", "WEEKDAYS", "WEEKLY"] as const;
export type Frequency = (typeof FREQUENCIES)[number];

/** Next run strictly after `after`, on the wall clock of the given timezone (daylight saving included). */
export function computeNextRun(time: string, timezone: string, frequency: string, after: Date = new Date()): Date {
  const [hour, minute] = time.split(":").map(Number);
  const pad = (n: number) => String(n).padStart(2, "0");
  const hours = frequency === "TWICE_DAILY" ? [hour % 12, (hour % 12) + 12] : [hour];
  const today = dayjs(after).tz(timezone).format("YYYY-MM-DD");
  for (let i = 0; i <= 8; i++) {
    const day = dayjs(today).add(i, "day");
    if (frequency === "WEEKDAYS" && [0, 6].includes(day.day())) continue;
    if (frequency === "WEEKLY" && day.day() !== 1) continue;
    for (const h of hours) {
      const candidate = dayjs.tz(`${day.format("YYYY-MM-DD")} ${pad(h)}:${pad(minute)}`, timezone).toDate();
      if (candidate > after) return candidate;
    }
  }
  throw new Error("Could not compute the next run");
}
