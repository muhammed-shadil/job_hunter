import cron, { type ScheduledTask } from "node-cron";
import { prisma } from "../config/db.js";
import { enqueueSearch, retryExecution } from "../services/searchRunner.js";
import { errorMessage, HttpError } from "../utils/errors.js";
import { log } from "../utils/logger.js";
import { computeNextRun } from "./nextRun.js";

const LATE_MS = 10 * 60_000;
const RETRY_AFTER_MS = 30 * 60_000;
const MAX_AUTO_RETRIES = 2;

/**
 * Runs every minute and starts whatever is due. The due time lives in the database, so a run missed because the
 * laptop was off or asleep is simply still due at the next tick and is started then as a catch-up.
 */
export async function tick(now = new Date()) {
  const due = await prisma.scheduledSearch.findMany({
    where: { enabled: true, nextRunAt: { lte: now }, configuration: { isActive: true, profile: { isActive: true, deletedAt: null } } },
  });
  for (const schedule of due) {
    const late = now.getTime() - schedule.nextRunAt!.getTime() > LATE_MS;
    try {
      await enqueueSearch(schedule.configurationId, late ? "CATCH_UP" : "SCHEDULED", { scheduleId: schedule.id });
      if (late) log.info(`Catching up a search missed at ${schedule.nextRunAt!.toISOString()}`);
    } catch (error) {
      // 409: a run is in progress. Stay due and start right after it.
      if (error instanceof HttpError && error.status === 409) continue;
      log.warn(`Scheduled search skipped: ${errorMessage(error)}`);
    }
    await prisma.scheduledSearch.update({ where: { id: schedule.id }, data: { nextRunAt: computeNextRun(schedule.time, schedule.timezone, schedule.frequency, now) } });
  }
  await retryRecentFailures(now);
}

/** Wi-Fi is often not up yet when a laptop wakes, so failed automatic runs get two more chances. */
async function retryRecentFailures(now: Date) {
  const schedules = await prisma.scheduledSearch.findMany({
    where: { enabled: true, configuration: { isActive: true, profile: { isActive: true, deletedAt: null } } },
    include: { configuration: { include: { executions: { orderBy: { createdAt: "desc" }, take: MAX_AUTO_RETRIES + 1 } } } },
  });
  for (const { configuration } of schedules) {
    const [last] = configuration.executions;
    if (!last?.finishedAt || last.failures === 0 || !["SCHEDULED", "CATCH_UP", "AUTO_RETRY"].includes(last.trigger)) continue;
    const age = now.getTime() - last.finishedAt.getTime();
    if (age < RETRY_AFTER_MS || age > 12 * 3600_000) continue;
    if (configuration.executions.filter((e) => e.trigger === "AUTO_RETRY").length >= MAX_AUTO_RETRIES) continue;
    await retryExecution(last.id, "AUTO_RETRY").catch((e) => log.warn(`Automatic retry skipped: ${errorMessage(e)}`));
  }
}

/** Searches cut off by a shutdown did not move their checkpoints. Mark them and run the unfinished part again. */
export async function recoverInterrupted() {
  const stuck = await prisma.searchExecution.findMany({ where: { status: { in: ["PENDING", "RUNNING"] } } });
  const message = "JobHunt was stopped before this search finished";
  for (const execution of stuck) {
    await prisma.searchExecutionSource.updateMany({ where: { executionId: execution.id, status: { in: ["PENDING", "RUNNING"] } }, data: { status: "FAILED", error: message, finishedAt: new Date() } });
    const failures = await prisma.searchExecutionSource.count({ where: { executionId: execution.id, status: { not: "COMPLETED" } } });
    await prisma.searchExecution.update({ where: { id: execution.id }, data: { status: "FAILED", error: message, failures, finishedAt: new Date() } });
  }
  for (const execution of stuck) await retryExecution(execution.id, "CATCH_UP").catch((e) => log.warn(`Could not resume: ${errorMessage(e)}`));
}

let task: ScheduledTask | undefined;
let busy = false;
const safeTick = async () => {
  if (busy) return;
  busy = true;
  try { await tick(); } catch (error) { log.error("Scheduler tick failed", error); } finally { busy = false; }
};
export async function startScheduler() {
  await recoverInterrupted();
  await safeTick();
  task = cron.schedule("* * * * *", safeTick);
}
export const stopScheduler = () => void task?.stop();
