import type { JobSourceProvider } from "../interfaces/JobSourceProvider.js";

/** A platform with no permitted automated access: it can only build links for the user's own browser. */
export const manualProvider = (p: Omit<JobSourceProvider, "integrationType" | "unavailableReason" | "search" | "limitation"> & { reason: string }): JobSourceProvider => {
  const { reason, ...rest } = p;
  return { ...rest, integrationType: "MANUAL", limitation: reason, unavailableReason: () => reason };
};
/** Smallest allowed value that still covers the requested number of days. */
export const coverDays = (days: number, allowed: number[]) => allowed.find((a) => a >= days) ?? null;
