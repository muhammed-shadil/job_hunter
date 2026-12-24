export const STATUSES = ["NEW", "INTERESTED", "SHORTLISTED", "APPLIED", "ASSESSMENT", "INTERVIEW_SCHEDULED", "INTERVIEW_COMPLETED", "OFFER_RECEIVED", "REJECTED", "NOT_INTERESTED"] as const;
export type Status = (typeof STATUSES)[number];
/** Reaching one of these means an application exists, so a resume version must be on record. */
export const APPLIED_STAGES: Status[] = ["APPLIED", "ASSESSMENT", "INTERVIEW_SCHEDULED", "INTERVIEW_COMPLETED", "OFFER_RECEIVED"];
export const WORK_MODES = ["REMOTE", "HYBRID", "ONSITE"] as const;
export const EMPLOYMENT_TYPES = ["FULL_TIME", "PART_TIME", "CONTRACT", "TEMPORARY", "INTERNSHIP"] as const;
