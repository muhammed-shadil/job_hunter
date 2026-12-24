import { createHash } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "../config/db.js";
import { paths } from "../config/index.js";
import { badRequest, notFound } from "../utils/errors.js";
import { slugify } from "../utils/text.js";

const TYPES: Record<string, { mime: string; valid: (b: Buffer) => boolean }> = {
  ".pdf": { mime: "application/pdf", valid: (b) => b.subarray(0, 1024).includes("%PDF-") },
  ".doc": { mime: "application/msword", valid: (b) => b.subarray(0, 8).equals(Buffer.from("d0cf11e0a1b11ae1", "hex")) },
  ".docx": { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", valid: (b) => b.subarray(0, 4).equals(Buffer.from("504b0304", "hex")) && b.includes("word/") },
};

/** Keeps the readable part of the name; anything that could affect a path is dropped. */
export function safeFileName(original: string): { name: string; ext: string } {
  const base = original.split(/[\\/]/).pop() ?? "";
  const ext = path.extname(base).toLowerCase();
  if (!TYPES[ext]) throw badRequest("Only PDF, DOC and DOCX files are allowed.");
  return { name: `${slugify(base.slice(0, -ext.length)).replace(/^(con|prn|aux|nul|com\d|lpt\d)$/, "resume-$1")}${ext}`, ext };
}

export async function uniqueSlug(name: string) {
  const base = slugify(name);
  for (let i = 1; ; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    if (!(await prisma.resumeProfile.findUnique({ where: { slug } }))) return slug;
  }
}

export async function addVersion(profileId: string, file: { originalname: string; buffer: Buffer }, notes?: string) {
  const profile = await prisma.resumeProfile.findFirst({ where: { id: profileId, deletedAt: null } });
  if (!profile) throw notFound("Resume profile");
  // Multer decodes names as latin1; browsers send UTF-8.
  const originalName = Buffer.from(file.originalname, "latin1").toString("utf8").split(/[\\/]/).pop()!;
  const { name, ext } = safeFileName(originalName);
  if (!TYPES[ext].valid(file.buffer)) throw badRequest(`This file is not a valid ${ext.slice(1).toUpperCase()} document.`);

  const last = await prisma.resumeVersion.aggregate({ where: { profileId }, _max: { version: true } });
  const version = (last._max.version ?? 0) + 1;
  const relative = `${profile.slug}/version-${version}/${name}`;
  const target = path.join(paths.resumes, relative);
  await mkdir(path.dirname(target), { recursive: true });
  // "wx" refuses to replace an existing file.
  await writeFile(target, file.buffer, { flag: "wx" });
  try {
    return await prisma.resumeVersion.create({
      data: { profileId, version, originalName, storedPath: relative, mimeType: TYPES[ext].mime, size: file.buffer.length, sha256: createHash("sha256").update(file.buffer).digest("hex"), notes: notes || null },
    });
  } catch (error) {
    await rm(target, { force: true });
    throw error;
  }
}

export async function resumeFile(versionId: string) {
  const version = await prisma.resumeVersion.findUnique({ where: { id: versionId } });
  if (!version) throw notFound("Resume version");
  const full = path.resolve(paths.resumes, version.storedPath);
  if (!full.startsWith(path.resolve(paths.resumes) + path.sep)) throw badRequest("Invalid resume path");
  return { version, full };
}

/** With applications on record the profile is only hidden, so those applications keep their exact resume. */
export async function deleteProfile(id: string) {
  const profile = await prisma.resumeProfile.findFirst({ where: { id, deletedAt: null } });
  if (!profile) throw notFound("Resume profile");
  const running = await prisma.searchExecution.count({ where: { configuration: { profileId: id }, status: { in: ["PENDING", "RUNNING"] } } });
  if (running) throw badRequest("A search for this profile is running. Cancel it first.");
  const applications = await prisma.application.count({ where: { resumeVersion: { profileId: id } } });
  if (applications) {
    await prisma.resumeProfile.update({ where: { id }, data: { deletedAt: new Date(), isActive: false } });
    await prisma.scheduledSearch.updateMany({ where: { configuration: { profileId: id } }, data: { enabled: false, nextRunAt: null } });
    return { hidden: true, applications };
  }
  await prisma.resumeProfile.delete({ where: { id } });
  await rm(path.join(paths.resumes, profile.slug), { recursive: true, force: true });
  return { hidden: false, applications: 0 };
}
