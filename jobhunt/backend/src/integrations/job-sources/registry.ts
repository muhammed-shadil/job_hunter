import type { JobSourceProvider } from "./interfaces/JobSourceProvider.js";
import { manualProvider } from "./providers/manual.js";
import { AdzunaProvider } from "./providers/AdzunaProvider.js";
import { ArbeitnowProvider } from "./providers/ArbeitnowProvider.js";
import { AshbyProvider } from "./providers/AshbyProvider.js";
import { FounditProvider } from "./providers/FounditProvider.js";
import { GlassdoorProvider } from "./providers/GlassdoorProvider.js";
import { GoogleSearchProvider } from "./providers/GoogleSearchProvider.js";
import { GreenhouseProvider } from "./providers/GreenhouseProvider.js";
import { HimalayasProvider } from "./providers/HimalayasProvider.js";
import { IndeedProvider } from "./providers/IndeedProvider.js";
import { JobicyProvider } from "./providers/JobicyProvider.js";
import { LeverProvider } from "./providers/LeverProvider.js";
import { LinkedInProvider } from "./providers/LinkedInProvider.js";
import { NaukriProvider } from "./providers/NaukriProvider.js";
import { RemoteOkProvider } from "./providers/RemoteOkProvider.js";
import { RemotiveProvider } from "./providers/RemotiveProvider.js";
import { WeWorkRemotelyProvider } from "./providers/WeWorkRemotelyProvider.js";
import { WellfoundProvider } from "./providers/WellfoundProvider.js";
import { WorkingNomadsProvider } from "./providers/WorkingNomadsProvider.js";

/** Holds jobs added by hand or from company pages that belong to no other source. */
const OtherProvider = manualProvider({
  id: "other",
  name: "Company site / other",
  homepage: "",
  description: "Jobs you add by hand, by URL or by CSV from anywhere else.",
  coverage: "Anything you import",
  reason: "Filled by manual entry and import only.",
});

export const providers: JobSourceProvider[] = [
  GoogleSearchProvider, LinkedInProvider, IndeedProvider, NaukriProvider, WellfoundProvider, FounditProvider, GlassdoorProvider,
  AdzunaProvider, HimalayasProvider, ArbeitnowProvider, JobicyProvider, RemotiveProvider, RemoteOkProvider, WeWorkRemotelyProvider, WorkingNomadsProvider,
  GreenhouseProvider, LeverProvider, AshbyProvider, OtherProvider,
];

const byId = new Map(providers.map((p) => [p.id, p]));
export const getProvider = (id: string) => byId.get(id);

const HOSTS: [RegExp, string][] = [
  [/(^|\.)linkedin\.com$/, "linkedin"], [/(^|\.)indeed\.[a-z.]+$/, "indeed"], [/(^|\.)naukri\.com$/, "naukri"], [/(^|\.)(wellfound|angel)\.(com|co)$/, "wellfound"],
  [/(^|\.)foundit(gulf)?\.[a-z.]+$/, "foundit"], [/(^|\.)glassdoor\.[a-z.]+$/, "glassdoor"], [/(^|\.)adzuna\.[a-z.]+$/, "adzuna"], [/(^|\.)himalayas\.app$/, "himalayas"],
  [/(^|\.)arbeitnow\.com$/, "arbeitnow"], [/(^|\.)jobicy\.com$/, "jobicy"], [/(^|\.)remotive\.com$/, "remotive"], [/(^|\.)remoteok\.com$/, "remoteok"],
  [/(^|\.)weworkremotely\.com$/, "weworkremotely"], [/(^|\.)workingnomads\.com$/, "workingnomads"], [/(^|\.)greenhouse\.io$/, "greenhouse"],
  [/(^|\.)lever\.co$/, "lever"], [/(^|\.)ashbyhq\.com$/, "ashby"],
];
export function sourceFromUrl(url: string): string {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return HOSTS.find(([re]) => re.test(host))?.[1] ?? "other";
  } catch {
    return "other";
  }
}
