import { PrismaClient } from "@prisma/client";
import { config } from "./index.js";

export const prisma = new PrismaClient({ datasourceUrl: config.databaseUrl });

export async function connectDb() {
  await prisma.$connect();
  // WAL lets the UI read while a search is writing.
  await prisma.$queryRawUnsafe("PRAGMA journal_mode=WAL");
  await prisma.$queryRawUnsafe("PRAGMA busy_timeout=10000");
}
