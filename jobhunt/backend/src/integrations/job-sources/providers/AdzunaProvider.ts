import { getSecret } from "../../../config/secrets.js";
import { DAY_MS, parseDate } from "../../../utils/dates.js";
import { countryFromCode } from "../../../utils/locations.js";
import { getData, sleep } from "../http.js";
import type { JobSourceProvider } from "../interfaces/JobSourceProvider.js";

interface AdzunaJob {
  id: string; title: string; redirect_url: string; created: string; description?: string; salary_min?: number; salary_max?: number; salary_is_predicted?: string | number;
  company?: { display_name?: string }; location?: { display_name?: string }; contract_type?: string; contract_time?: string;
}
const COUNTRIES = ["at", "au", "be", "br", "ca", "ch", "de", "es", "fr", "gb", "in", "it", "mx", "nl", "nz", "pl", "sg", "us", "za"];
const CURRENCY: Record<string, string> = { au: "AUD", br: "BRL", ca: "CAD", ch: "CHF", gb: "GBP", in: "INR", mx: "MXN", nz: "NZD", pl: "PLN", sg: "SGD", us: "USD", za: "ZAR" };
/** Free accounts get 250 calls a day, so one run may use only part of that. */
const MAX_CALLS = 120;

export const AdzunaProvider: JobSourceProvider = {
  id: "adzuna",
  name: "Adzuna",
  integrationType: "AUTHORIZED_API",
  homepage: "https://www.adzuna.com",
  description: "Official aggregator API with keyword search by country. Needs a free key.",
  coverage: "India, US, UK, Canada, Germany, Netherlands, Australia, Singapore and 11 more countries",
  limitation: "Descriptions are excerpts, and work mode is usually not stated. Free keys allow about 250 calls a day.",
  credentials: [{ key: "ADZUNA_APP_ID", label: "Application ID" }, { key: "ADZUNA_APP_KEY", label: "Application key" }],
  credentialsHelp: "Register free at https://developer.adzuna.com/ and copy the Application ID and key from your dashboard.",
  defaultSettings: { worldwideCountries: ["in", "us", "gb", "ca", "de", "nl", "au", "sg"] },
  unavailableReason: () => (getSecret("ADZUNA_APP_ID") && getSecret("ADZUNA_APP_KEY") ? null : "Add your free Adzuna key to enable this source."),
  async *search({ terms, from, countries, matchDescription, settings, signal }) {
    const wanted = countries.length
      ? COUNTRIES.filter((cc) => countries.includes(countryFromCode(cc)!))
      : (settings.worldwideCountries as string[] | undefined ?? []).filter((cc) => COUNTRIES.includes(cc));
    if (!wanted.length) return { limitation: "Adzuna does not cover any of the selected countries." };
    const days = Math.max(1, Math.ceil((Date.now() - from.getTime()) / DAY_MS));
    let calls = 0;
    for (const cc of wanted)
      for (const term of terms)
        for (let page = 1; ; page++) {
          if (calls++ >= MAX_CALLS) return { errors: [`Stopped after ${MAX_CALLS} calls to protect the free daily quota. Use fewer keywords or countries.`] };
          const { results = [] } = await getData<{ results: AdzunaJob[] }>(`https://api.adzuna.com/v1/api/jobs/${cc}/search/${page}`, {
            params: {
              app_id: getSecret("ADZUNA_APP_ID"), app_key: getSecret("ADZUNA_APP_KEY"), results_per_page: 50, max_days_old: days, sort_by: "date",
              [matchDescription ? "what" : "title_only"]: term, "content-type": "application/json",
            },
            signal,
          });
          yield {
            fetched: results.length,
            jobs: results.map((j) => {
              const estimated = String(j.salary_is_predicted) === "1";
              return {
                externalId: `${cc}:${j.id}`, url: j.redirect_url, title: j.title, company: j.company?.display_name ?? "", location: j.location?.display_name,
                countryCode: cc, employmentType: [j.contract_time, j.contract_type].filter(Boolean).join(", "), descriptionHtml: j.description,
                // Adzuna's own salary estimates are not something the employer stated, so they are left out.
                salaryMin: estimated ? null : j.salary_min, salaryMax: estimated ? null : j.salary_max, salaryCurrency: CURRENCY[cc] ?? "EUR", salaryPeriod: "annual",
                postedAt: j.created,
              };
            }),
          };
          await sleep(2500, signal);
          if (results.length < 50 || (parseDate(results.at(-1)?.created) ?? new Date()) < from) break;
        }
    return {};
  },
};
