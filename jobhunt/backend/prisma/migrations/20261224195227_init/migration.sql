-- CreateTable
CREATE TABLE "AppSetting" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "value" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "ResumeProfile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "targetRole" TEXT NOT NULL,
    "experienceYears" REAL,
    "skillsJson" TEXT NOT NULL DEFAULT '[]',
    "countriesJson" TEXT NOT NULL DEFAULT '[]',
    "citiesJson" TEXT NOT NULL DEFAULT '[]',
    "remote" BOOLEAN NOT NULL DEFAULT true,
    "hybrid" BOOLEAN NOT NULL DEFAULT true,
    "onsite" BOOLEAN NOT NULL DEFAULT true,
    "employmentTypesJson" TEXT NOT NULL DEFAULT '[]',
    "minSalary" REAL,
    "maxSalary" REAL,
    "salaryCurrency" TEXT,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ResumeVersion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "originalName" TEXT NOT NULL,
    "storedPath" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ResumeVersion_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "ResumeProfile" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "JobSource" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "settingsJson" TEXT NOT NULL DEFAULT '{}',
    "lastSuccessAt" DATETIME,
    "lastError" TEXT,
    "lastErrorAt" DATETIME
);

-- CreateTable
CREATE TABLE "Job" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "normalizedTitle" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "normalizedCompany" TEXT NOT NULL,
    "locationKey" TEXT NOT NULL,
    "companyWebsite" TEXT,
    "locationText" TEXT,
    "country" TEXT,
    "region" TEXT,
    "city" TEXT,
    "workMode" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "remoteEligibilityJson" TEXT,
    "salaryMin" REAL,
    "salaryMax" REAL,
    "salaryCurrency" TEXT,
    "salaryPeriod" TEXT,
    "salaryText" TEXT,
    "experience" TEXT,
    "employmentType" TEXT,
    "description" TEXT,
    "skillsJson" TEXT NOT NULL DEFAULT '[]',
    "jobPostedAt" DATETIME,
    "firstDiscoveredAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sourceUpdatedAt" DATETIME,
    "isManual" BOOLEAN NOT NULL DEFAULT false
);

-- CreateTable
CREATE TABLE "JobSourceListing" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jobId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "canonicalUrl" TEXT NOT NULL,
    "postedAt" DATETIME,
    "sourceUpdatedAt" DATETIME,
    "firstSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "JobSourceListing_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "JobSourceListing_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "JobSource" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "JobDiscovery" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jobId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "configurationId" TEXT,
    "executionId" TEXT,
    "matchedQuery" TEXT,
    "isHistorical" BOOLEAN NOT NULL DEFAULT false,
    "discoveredAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "JobDiscovery_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "JobDiscovery_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "ResumeProfile" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "JobDiscovery_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "JobSource" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "JobDiscovery_configurationId_fkey" FOREIGN KEY ("configurationId") REFERENCES "JobSearchConfiguration" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "JobDiscovery_executionId_fkey" FOREIGN KEY ("executionId") REFERENCES "SearchExecution" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ProfileJob" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileId" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "saved" BOOLEAN NOT NULL DEFAULT false,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "isHistorical" BOOLEAN NOT NULL DEFAULT false,
    "firstDiscoveredAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "statusChangedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProfileJob_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "ResumeProfile" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ProfileJob_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "JobSearchConfiguration" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "queriesJson" TEXT NOT NULL DEFAULT '[]',
    "excludeKeywordsJson" TEXT NOT NULL DEFAULT '[]',
    "countriesJson" TEXT NOT NULL DEFAULT '[]',
    "citiesJson" TEXT NOT NULL DEFAULT '[]',
    "workModesJson" TEXT NOT NULL DEFAULT '["REMOTE","HYBRID","ONSITE"]',
    "employmentTypesJson" TEXT NOT NULL DEFAULT '[]',
    "sourcesJson" TEXT NOT NULL DEFAULT '[]',
    "matchDescription" BOOLEAN NOT NULL DEFAULT false,
    "historicalDays" INTEGER NOT NULL DEFAULT 30,
    "historicalFrom" DATETIME,
    "historicalTo" DATETIME,
    "maxResultsPerProvider" INTEGER NOT NULL DEFAULT 1000,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "JobSearchConfiguration_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "ResumeProfile" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ScheduledSearch" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "configurationId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "time" TEXT NOT NULL DEFAULT '08:00',
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "frequency" TEXT NOT NULL DEFAULT 'DAILY',
    "overlapDays" INTEGER NOT NULL DEFAULT 3,
    "reconcileEveryDays" INTEGER NOT NULL DEFAULT 7,
    "reconcileWindowDays" INTEGER NOT NULL DEFAULT 30,
    "nextRunAt" DATETIME,
    "lastRunAt" DATETIME,
    "lastSuccessAt" DATETIME,
    CONSTRAINT "ScheduledSearch_configurationId_fkey" FOREIGN KEY ("configurationId") REFERENCES "JobSearchConfiguration" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SearchExecution" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "configurationId" TEXT NOT NULL,
    "scheduleId" TEXT,
    "trigger" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "retryOfId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" DATETIME,
    "finishedAt" DATETIME,
    "fetched" INTEGER NOT NULL DEFAULT 0,
    "matched" INTEGER NOT NULL DEFAULT 0,
    "newJobs" INTEGER NOT NULL DEFAULT 0,
    "duplicates" INTEGER NOT NULL DEFAULT 0,
    "failures" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    CONSTRAINT "SearchExecution_configurationId_fkey" FOREIGN KEY ("configurationId") REFERENCES "JobSearchConfiguration" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SearchExecution_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "ScheduledSearch" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SearchExecutionSource" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "executionId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "windowFrom" DATETIME NOT NULL,
    "windowTo" DATETIME NOT NULL,
    "pages" INTEGER NOT NULL DEFAULT 0,
    "fetched" INTEGER NOT NULL DEFAULT 0,
    "matched" INTEGER NOT NULL DEFAULT 0,
    "newJobs" INTEGER NOT NULL DEFAULT 0,
    "duplicates" INTEGER NOT NULL DEFAULT 0,
    "limitation" TEXT,
    "error" TEXT,
    "startedAt" DATETIME,
    "finishedAt" DATETIME,
    CONSTRAINT "SearchExecutionSource_executionId_fkey" FOREIGN KEY ("executionId") REFERENCES "SearchExecution" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SearchExecutionSource_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "JobSource" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SearchCheckpoint" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "configurationId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "historicalStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "historicalFrom" DATETIME,
    "historicalTo" DATETIME,
    "historicalCompletedAt" DATETIME,
    "checkpointAt" DATETIME,
    "lastReconciledAt" DATETIME,
    "lastAttemptAt" DATETIME,
    "lastError" TEXT,
    CONSTRAINT "SearchCheckpoint_configurationId_fkey" FOREIGN KEY ("configurationId") REFERENCES "JobSearchConfiguration" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SearchCheckpoint_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "JobSource" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Application" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileJobId" TEXT NOT NULL,
    "resumeVersionId" TEXT NOT NULL,
    "applicationDate" DATETIME NOT NULL,
    "recruiterName" TEXT,
    "recruiterEmail" TEXT,
    "recruiterPhone" TEXT,
    "followUpDate" DATETIME,
    "salaryOffered" TEXT,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Application_profileJobId_fkey" FOREIGN KEY ("profileJobId") REFERENCES "ProfileJob" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Application_resumeVersionId_fkey" FOREIGN KEY ("resumeVersionId") REFERENCES "ResumeVersion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ApplicationActivity" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileJobId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "fromStatus" TEXT,
    "toStatus" TEXT,
    "message" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ApplicationActivity_profileJobId_fkey" FOREIGN KEY ("profileJobId") REFERENCES "ProfileJob" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Interview" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileJobId" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'INTERVIEW',
    "company" TEXT NOT NULL,
    "title" TEXT,
    "scheduledAt" DATETIME NOT NULL,
    "interviewer" TEXT,
    "meetingUrl" TEXT,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'UPCOMING',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Interview_profileJobId_fkey" FOREIGN KEY ("profileJobId") REFERENCES "ProfileJob" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "JobNote" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jobId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "JobNote_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "ResumeProfile_slug_key" ON "ResumeProfile"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "ResumeVersion_storedPath_key" ON "ResumeVersion"("storedPath");

-- CreateIndex
CREATE UNIQUE INDEX "ResumeVersion_profileId_version_key" ON "ResumeVersion"("profileId", "version");

-- CreateIndex
CREATE INDEX "Job_normalizedCompany_normalizedTitle_idx" ON "Job"("normalizedCompany", "normalizedTitle");

-- CreateIndex
CREATE INDEX "Job_firstDiscoveredAt_idx" ON "Job"("firstDiscoveredAt");

-- CreateIndex
CREATE INDEX "Job_jobPostedAt_idx" ON "Job"("jobPostedAt");

-- CreateIndex
CREATE INDEX "Job_country_idx" ON "Job"("country");

-- CreateIndex
CREATE INDEX "JobSourceListing_canonicalUrl_idx" ON "JobSourceListing"("canonicalUrl");

-- CreateIndex
CREATE INDEX "JobSourceListing_jobId_idx" ON "JobSourceListing"("jobId");

-- CreateIndex
CREATE UNIQUE INDEX "JobSourceListing_sourceId_externalId_key" ON "JobSourceListing"("sourceId", "externalId");

-- CreateIndex
CREATE INDEX "JobDiscovery_profileId_discoveredAt_idx" ON "JobDiscovery"("profileId", "discoveredAt");

-- CreateIndex
CREATE UNIQUE INDEX "JobDiscovery_jobId_profileId_sourceId_key" ON "JobDiscovery"("jobId", "profileId", "sourceId");

-- CreateIndex
CREATE INDEX "ProfileJob_profileId_firstDiscoveredAt_idx" ON "ProfileJob"("profileId", "firstDiscoveredAt");

-- CreateIndex
CREATE INDEX "ProfileJob_status_idx" ON "ProfileJob"("status");

-- CreateIndex
CREATE UNIQUE INDEX "ProfileJob_profileId_jobId_key" ON "ProfileJob"("profileId", "jobId");

-- CreateIndex
CREATE INDEX "JobSearchConfiguration_profileId_idx" ON "JobSearchConfiguration"("profileId");

-- CreateIndex
CREATE UNIQUE INDEX "ScheduledSearch_configurationId_key" ON "ScheduledSearch"("configurationId");

-- CreateIndex
CREATE INDEX "ScheduledSearch_enabled_nextRunAt_idx" ON "ScheduledSearch"("enabled", "nextRunAt");

-- CreateIndex
CREATE INDEX "SearchExecution_configurationId_createdAt_idx" ON "SearchExecution"("configurationId", "createdAt");

-- CreateIndex
CREATE INDEX "SearchExecution_status_idx" ON "SearchExecution"("status");

-- CreateIndex
CREATE UNIQUE INDEX "SearchExecutionSource_executionId_sourceId_key" ON "SearchExecutionSource"("executionId", "sourceId");

-- CreateIndex
CREATE UNIQUE INDEX "SearchCheckpoint_configurationId_sourceId_key" ON "SearchCheckpoint"("configurationId", "sourceId");

-- CreateIndex
CREATE UNIQUE INDEX "Application_profileJobId_key" ON "Application"("profileJobId");

-- CreateIndex
CREATE INDEX "Application_followUpDate_idx" ON "Application"("followUpDate");

-- CreateIndex
CREATE INDEX "ApplicationActivity_profileJobId_createdAt_idx" ON "ApplicationActivity"("profileJobId", "createdAt");

-- CreateIndex
CREATE INDEX "Interview_status_scheduledAt_idx" ON "Interview"("status", "scheduledAt");
