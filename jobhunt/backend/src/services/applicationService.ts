import { prisma } from "../config/db.js";
import { badRequest, notFound } from "../utils/errors.js";
import { APPLIED_STAGES, type Status } from "./statuses.js";

const label = (s: string) => s.toLowerCase().replace(/_/g, " ");

export async function setStatus(profileJobId: string, status: Status, input: { resumeVersionId?: string; applicationDate?: Date } = {}) {
  const pj = await prisma.profileJob.findUnique({ where: { id: profileJobId }, include: { application: true } });
  if (!pj) throw notFound("Job");
  let resumeVersionId: string | undefined;
  if (APPLIED_STAGES.includes(status) && !pj.application) {
    const version = await prisma.resumeVersion.findFirst({ where: { profileId: pj.profileId, id: input.resumeVersionId }, orderBy: { version: "desc" } });
    if (!version) throw badRequest(input.resumeVersionId ? "That resume version does not belong to this profile." : "Upload a resume to this profile first, so the application records which version you used.");
    resumeVersionId = version.id;
  }
  await prisma.$transaction(async (tx) => {
    if (resumeVersionId) {
      await tx.application.create({ data: { profileJobId, resumeVersionId, applicationDate: input.applicationDate ?? new Date() } });
      await tx.applicationActivity.create({ data: { profileJobId, type: "APPLICATION", message: "Application recorded" } });
    }
    if (pj.status !== status) {
      await tx.profileJob.update({ where: { id: profileJobId }, data: { status, statusChangedAt: new Date() } });
      await tx.applicationActivity.create({ data: { profileJobId, type: "STATUS", fromStatus: pj.status, toStatus: status } });
    }
  });
}

export async function updateApplication(profileJobId: string, input: { resumeVersionId?: string; applicationDate?: Date; recruiterName?: string | null; recruiterEmail?: string | null; recruiterPhone?: string | null; followUpDate?: Date | null; salaryOffered?: string | null; notes?: string | null }) {
  const app = await prisma.application.findUnique({ where: { profileJobId }, include: { profileJob: true, resumeVersion: true } });
  if (!app) throw notFound("Application");
  const messages: string[] = [];
  if (input.resumeVersionId && input.resumeVersionId !== app.resumeVersionId) {
    const version = await prisma.resumeVersion.findFirst({ where: { id: input.resumeVersionId, profileId: app.profileJob.profileId } });
    if (!version) throw badRequest("That resume version does not belong to this profile.");
    messages.push(`Resume corrected from version ${app.resumeVersion.version} to version ${version.version}`);
  }
  if (input.followUpDate !== undefined && input.followUpDate?.getTime() !== app.followUpDate?.getTime())
    messages.push(input.followUpDate ? `Follow-up set for ${input.followUpDate.toISOString().slice(0, 10)}` : "Follow-up done");
  await prisma.$transaction([
    prisma.application.update({ where: { profileJobId }, data: input }),
    ...messages.map((message) => prisma.applicationActivity.create({ data: { profileJobId, type: "UPDATE", message } })),
  ]);
}

const BEFORE_INTERVIEW: string[] = ["NEW", "INTERESTED", "SHORTLISTED", "APPLIED", "ASSESSMENT"];

export interface InterviewInput { profileJobId?: string | null; kind: "INTERVIEW" | "ASSESSMENT"; company: string; title?: string | null; scheduledAt: Date; interviewer?: string | null; meetingUrl?: string | null; notes?: string | null; status: "UPCOMING" | "COMPLETED" | "CANCELLED" }

/** Moves the linked application forward to match, never backward. */
async function syncStatus(i: { profileJobId?: string | null; kind: string; status: string }) {
  if (!i.profileJobId) return;
  const pj = await prisma.profileJob.findUnique({ where: { id: i.profileJobId } });
  if (!pj) return;
  let target: Status | null = null;
  if (i.kind === "INTERVIEW" && i.status === "UPCOMING" && (BEFORE_INTERVIEW.includes(pj.status) || pj.status === "INTERVIEW_COMPLETED")) target = "INTERVIEW_SCHEDULED";
  if (i.kind === "INTERVIEW" && i.status === "COMPLETED" && [...BEFORE_INTERVIEW, "INTERVIEW_SCHEDULED"].includes(pj.status)) target = "INTERVIEW_COMPLETED";
  if (i.kind === "ASSESSMENT" && i.status === "UPCOMING" && ["NEW", "INTERESTED", "SHORTLISTED", "APPLIED"].includes(pj.status)) target = "ASSESSMENT";
  if (target) await setStatus(pj.id, target);
}

async function checkLink(profileJobId?: string | null) {
  if (!profileJobId) return;
  const pj = await prisma.profileJob.findUnique({ where: { id: profileJobId }, include: { application: true } });
  if (!pj) throw notFound("Job");
  if (!pj.application) throw badRequest("Mark this job as applied before scheduling an interview for it.");
}

export async function createInterview(input: InterviewInput) {
  await checkLink(input.profileJobId);
  const interview = await prisma.interview.create({ data: input });
  if (input.profileJobId) await prisma.applicationActivity.create({ data: { profileJobId: input.profileJobId, type: "INTERVIEW", message: `${label(input.kind)} added for ${input.scheduledAt.toISOString()}` } });
  await syncStatus(interview);
  return interview;
}
export async function updateInterview(id: string, input: Partial<InterviewInput>) {
  if (!(await prisma.interview.findUnique({ where: { id } }))) throw notFound("Interview");
  await checkLink(input.profileJobId);
  const interview = await prisma.interview.update({ where: { id }, data: input });
  if (input.status) await syncStatus(interview);
  return interview;
}

export async function reminders(waitDays: number) {
  const now = new Date();
  const include = { profileJob: { include: { job: { select: { id: true, title: true, company: true } }, profile: { select: { name: true } } } } } as const;
  const [upcoming, past, followUps, applied] = await Promise.all([
    prisma.interview.findMany({ where: { status: "UPCOMING" }, include, orderBy: { scheduledAt: "asc" } }),
    prisma.interview.findMany({ where: { status: { not: "UPCOMING" } }, include, orderBy: { scheduledAt: "desc" }, take: 100 }),
    prisma.application.findMany({ where: { followUpDate: { not: null } }, include, orderBy: { followUpDate: "asc" } }),
    prisma.application.findMany({ where: { profileJob: { status: { in: ["APPLIED", "ASSESSMENT", "INTERVIEW_COMPLETED"] }, statusChangedAt: { lte: new Date(now.getTime() - waitDays * 86_400_000) } } }, include, orderBy: { applicationDate: "asc" } }),
  ]);
  return { interviews: upcoming.filter((i) => i.kind === "INTERVIEW"), assessments: upcoming.filter((i) => i.kind === "ASSESSMENT"), past, followUps, awaitingResponse: applied };
}
