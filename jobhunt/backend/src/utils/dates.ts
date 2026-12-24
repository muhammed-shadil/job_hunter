import dayjs from "dayjs";
import timezone from "dayjs/plugin/timezone.js";
import utc from "dayjs/plugin/utc.js";

dayjs.extend(utc);
dayjs.extend(timezone);
export { dayjs };

export const DAY_MS = 86_400_000;
export const daysBefore = (date: Date, days: number) => new Date(date.getTime() - days * DAY_MS);

/** Parses a source-supplied date. Returns null rather than guessing. */
export function parseDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === "") return null;
  let date: Date;
  if (typeof value === "number") {
    date = new Date(value < 1e11 ? value * 1000 : value);
  } else {
    let text = String(value).trim();
    // Timestamps without an offset are treated as UTC, so results do not depend on the laptop's timezone.
    if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(text)) text = `${text.replace(" ", "T")}Z`;
    date = new Date(text);
  }
  const t = date.getTime();
  return Number.isNaN(t) || t < Date.UTC(2000, 0, 1) || t > Date.now() + 2 * DAY_MS ? null : date;
}

export function isValidTimezone(tz: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const startOfDay = (tz: string, at: Date = new Date()) => dayjs(at).tz(tz).startOf("day").toDate();
/** Converts a YYYY-MM-DD calendar day in a timezone to its [start, end) instants. */
export function dayRange(day: string, tz: string): [Date, Date] {
  const start = dayjs.tz(`${day} 00:00`, tz);
  const next = dayjs(day).add(1, "day").format("YYYY-MM-DD");
  return [start.toDate(), dayjs.tz(`${next} 00:00`, tz).toDate()];
}
