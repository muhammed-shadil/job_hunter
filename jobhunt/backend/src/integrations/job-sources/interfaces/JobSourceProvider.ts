export type IntegrationType = "API" | "AUTHORIZED_API" | "PUBLIC_FEED" | "COMPANY_BOARDS" | "GOOGLE_INDEX" | "MANUAL";

/** What a provider hands over, before normalization. Leave a field out when the source does not state it. */
export interface RawJob {
  externalId: string;
  url: string;
  title: string;
  company: string;
  companyWebsite?: string | null;
  location?: string | null;
  countryCode?: string | null;
  workMode?: string | null;
  /** Place names the source gives for where remote applicants may live. */
  eligibility?: string[] | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string | null;
  salaryPeriod?: string | null;
  salaryText?: string | null;
  employmentType?: string | null;
  experience?: string | null;
  descriptionHtml?: string | null;
  skills?: string[];
  postedAt?: unknown;
  sourceUpdatedAt?: unknown;
}

export interface SearchRequest {
  queries: string[];
  /** Keyword-API terms derived from the queries ("Flutter Developer" -> "flutter"). */
  terms: string[];
  from: Date;
  to: Date;
  /** Empty means worldwide. */
  countries: string[];
  matchDescription: boolean;
  settings: Record<string, unknown>;
  /** Cheap pre-check so detail pages are only fetched for relevant titles. */
  titleMatches: (title: string) => boolean;
  signal: AbortSignal;
}

export interface SearchPage {
  jobs: RawJob[];
  /** Listings the source returned on this page, relevant or not. */
  fetched: number;
}

export interface SearchOutcome {
  /** Shown to the user when the source could not cover the whole request. Does not count as a failure. */
  limitation?: string;
  /** Parts that failed. Any entry makes the run partial and holds the checkpoint back. */
  errors?: string[];
}

export interface CredentialField {
  key: string;
  label: string;
}

export interface LinkRequest {
  query: string;
  country?: string;
  city?: string;
  remote: boolean;
  days: number;
  employmentType?: string;
  experienceYears?: number | null;
  company?: string;
}

export interface SearchLink {
  label: string;
  url: string;
}

export interface JobSourceProvider {
  id: string;
  name: string;
  integrationType: IntegrationType;
  homepage: string;
  description: string;
  coverage: string;
  /** Known, permanent restrictions of this source. */
  limitation?: string;
  credentials?: CredentialField[];
  credentialsHelp?: string;
  defaultSettings?: Record<string, unknown>;
  /** Null when searches can run; otherwise the reason they cannot. */
  unavailableReason(): string | null;
  /** Present only on sources that can genuinely be searched automatically. */
  search?(request: SearchRequest): AsyncGenerator<SearchPage, SearchOutcome>;
  /** Builds pre-filled URLs for the user's own browser. */
  buildLinks?(request: LinkRequest): SearchLink[];
}
