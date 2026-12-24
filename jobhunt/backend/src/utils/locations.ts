import { fold, uniq } from "./text.js";

/** ISO code <-> name, taken from the runtime's own CLDR data. */
const names = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
const codeToName = new Map<string, string>();
const lookup = new Map<string, string>();
const SKIP = new Set(["EU", "EZ", "UN", "QO", "XA", "XB", "ZZ", "AC", "CP", "CQ", "DG", "EA", "IC", "TA", "DD", "FX", "SU", "YU", "TP", "AN", "BU", "CS", "NT", "ZR", "UK", "RH", "VD", "YD", "HV", "DY", "NH"]);
for (let a = 65; a <= 90; a++)
  for (let b = 65; b <= 90; b++) {
    const code = String.fromCharCode(a, b);
    const name = SKIP.has(code) ? undefined : names.of(code);
    if (name) {
      codeToName.set(code, name);
      lookup.set(fold(name), name);
    }
  }
const alias = (code: string, ...keys: string[]) => keys.forEach((k) => lookup.set(k, codeToName.get(code)!));
alias("US", "usa", "us", "u.s.", "u.s.a.", "u.s", "united states of america", "estados unidos", "america");
alias("GB", "uk", "u.k.", "great britain", "england", "scotland", "wales", "northern ireland");
alias("AE", "uae", "u.a.e.", "emirates");
alias("DE", "deutschland", "alemania", "allemagne");
alias("NL", "holland", "the netherlands", "nederland");
alias("CZ", "czech republic", "czechia");
alias("ES", "espana");
alias("BR", "brasil");
alias("IT", "italia");
alias("AT", "osterreich");
alias("CH", "schweiz");
alias("PL", "polska");
alias("TR", "turkey", "turkiye");
alias("KR", "south korea", "korea");
alias("HK", "hong kong");
alias("VN", "vietnam", "viet nam");
alias("RU", "russia", "russian federation");
alias("IE", "republic of ireland");
// "Georgia" is both a country and a US state, so a bare mention stays unresolved.
lookup.delete("georgia");

const US_STATES = new Set("AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC".split(" "));
const US_STATE_NAMES = new Set(["california", "texas", "florida", "washington dc", "massachusetts", "illinois", "virginia", "colorado", "north carolina", "arizona", "pennsylvania", "ohio", "michigan", "new jersey", "oregon", "utah", "maryland", "minnesota", "tennessee"]);

const CITIES: Record<string, string> = {
  IN: "bangalore bengaluru hyderabad pune mumbai delhi|new delhi gurgaon gurugram noida chennai kolkata ahmedabad kochi|cochin thiruvananthapuram|trivandrum kozhikode|calicut coimbatore jaipur indore chandigarh|mysore|mysuru|mangalore|nagpur|navi mumbai|visakhapatnam|surat|vadodara|lucknow",
  US: "new york|new york city|nyc|san francisco|los angeles|seattle|chicago|boston|austin|denver|atlanta|san diego|san jose|palo alto|mountain view|sunnyvale|menlo park|miami|dallas|houston|philadelphia|phoenix|washington, d.c.|brooklyn|redwood city|santa monica|bellevue",
  GB: "london|manchester|edinburgh|bristol|leeds|glasgow|belfast|liverpool|sheffield",
  DE: "berlin|munich|munchen|hamburg|cologne|koln|frankfurt|frankfurt am main|stuttgart|dusseldorf|leipzig|dresden|hannover|nuremberg|nurnberg|karlsruhe|bonn|essen|dortmund|bremen|mannheim",
  NL: "amsterdam|rotterdam|utrecht|the hague|den haag|eindhoven|delft",
  AE: "dubai|abu dhabi|sharjah",
  AU: "sydney|melbourne|brisbane|perth|adelaide|canberra",
  CA: "toronto|vancouver|montreal|ottawa|calgary|waterloo|edmonton",
  IE: "dublin|cork|galway",
  FR: "paris|lyon|marseille|toulouse|bordeaux|nantes|lille",
  ES: "madrid|barcelona|valencia|malaga|seville",
  PT: "lisbon|lisboa|porto", IT: "milan|milano|rome|roma|turin", PL: "warsaw|krakow|wroclaw|gdansk|poznan",
  SE: "stockholm|gothenburg|malmo", DK: "copenhagen|aarhus", NO: "oslo", FI: "helsinki", CH: "zurich|geneva|basel|bern|lausanne",
  AT: "vienna|wien|graz", BE: "brussels|antwerp|ghent", CZ: "prague|brno", HU: "budapest", RO: "bucharest|cluj-napoca", GR: "athens",
  RS: "belgrade", BG: "sofia", EE: "tallinn", LT: "vilnius", LV: "riga", UA: "kyiv|kiev|lviv", TR: "istanbul|ankara", IL: "tel aviv|tel-aviv|haifa",
  JP: "tokyo|osaka", KR: "seoul", CN: "shanghai|beijing|shenzhen", TW: "taipei", TH: "bangkok", ID: "jakarta", MY: "kuala lumpur",
  PH: "manila|makati", VN: "ho chi minh city|hanoi", PK: "karachi|lahore|islamabad", BD: "dhaka", LK: "colombo", NP: "kathmandu",
  BR: "sao paulo|rio de janeiro", MX: "mexico city|guadalajara|monterrey", AR: "buenos aires", CO: "bogota|medellin", CL: "santiago", PE: "lima",
  ZA: "cape town|johannesburg", KE: "nairobi", NG: "lagos", EG: "cairo", SA: "riyadh|jeddah", QA: "doha", NZ: "auckland|wellington",
};
const cityToCode = new Map<string, string>();
for (const [code, list] of Object.entries(CITIES))
  for (const chunk of list.split("|"))
    for (const city of code === "IN" ? [chunk, ...(chunk.startsWith("new ") || chunk.startsWith("navi ") ? [] : chunk.split(" "))] : [chunk]) cityToCode.set(city, code);
lookup.has("singapore") && cityToCode.set("singapore", "SG");

export const WORLDWIDE = "Worldwide";
const REGION_ALIASES: Record<string, string> = {
  worldwide: WORLDWIDE, anywhere: WORLDWIDE, global: WORLDWIDE, "anywhere in the world": WORLDWIDE, "any location": WORLDWIDE, everywhere: WORLDWIDE,
  europe: "Europe", eu: "Europe", "european union": "Europe", "eu only": "Europe", eea: "Europe",
  emea: "EMEA", apac: "APAC", "asia pacific": "APAC", "asia-pacific": "APAC", asia: "Asia",
  latam: "Latin America", "latin america": "Latin America", "latin america (latam)": "Latin America", "south america": "South America",
  "north america": "North America", "middle east": "Middle East", "western asia": "Middle East", africa: "Africa", oceania: "Oceania", mena: "Middle East", americas: "Americas",
};
const c = (codes: string) => codes.split(" ");
const EUROPE = c("AL AD AT BY BE BA BG HR CY CZ DK EE FI FR DE GR HU IS IE IT LV LI LT LU MT MD MC ME NL MK NO PL PT RO RS SK SI ES SE CH UA GB");
const MIDDLE_EAST = c("AE BH IL IQ IR JO KW LB OM PS QA SA SY TR YE EG");
const AFRICA = c("DZ AO BJ BW BF CM CV CD CG CI EG ET GA GH GM GN KE LR LY MA MG ML MR MU MW MZ NA NE NG RW SC SL SN SO SS SD TG TN TZ UG ZA ZM ZW");
const ASIA = c("AF AM AZ BD BN BT CN GE HK ID IN JP KG KH KR KZ LA LK MM MN MO MV MY NP PH PK SG TH TJ TM TW UZ VN");
const OCEANIA = c("AU NZ FJ PG");
const LATAM = c("AR BO BR CL CO CR CU DO EC SV GT HN MX NI PA PY PE PR UY VE");
const NORTH_AMERICA = c("US CA MX");
const REGION_CODES: Record<string, string[]> = {
  Europe: EUROPE, "Middle East": MIDDLE_EAST, Africa: AFRICA, Asia: [...ASIA, ...MIDDLE_EAST], Oceania: OCEANIA, "Latin America": LATAM,
  "South America": c("AR BO BR CL CO EC GY PY PE SR UY VE"), "North America": NORTH_AMERICA, Americas: [...LATAM, ...NORTH_AMERICA],
  EMEA: [...EUROPE, ...MIDDLE_EAST, ...AFRICA], APAC: [...ASIA, ...OCEANIA],
};

export const countryNames = uniq([...codeToName.values()]).sort();
export const countryCode = (name: string) => [...codeToName].find(([, n]) => n === name)?.[0] ?? null;
export const countryFromCode = (code: string | null | undefined) => (code ? codeToName.get(code.toUpperCase()) ?? null : null);

const clean = (part: string) =>
  fold(part).replace(/\b(only|based|remote|hybrid|on-?site|metro(politan)? area|area|greater|full[- ]?time)\b/g, "").replace(/[()[\]*]/g, "").replace(/\s+/g, " ").replace(/^[\s\-–:.]+|[\s\-–:]+$/g, "").trim();

export const resolveCountry = (text: string): string | null => {
  const key = clean(text);
  return lookup.get(key) ?? lookup.get(key.replace(/\.$/, "")) ?? null;
};

export interface ParsedLocation {
  country: string | null;
  region: string | null;
  city: string | null;
  /** Every country or region named. Used as eligibility for remote jobs. */
  places: string[];
}

export function parseLocation(text: string | null | undefined): ParsedLocation {
  const empty: ParsedLocation = { country: null, region: null, city: null, places: [] };
  if (!text) return empty;
  const parts = text.split(/[,;|/•·()]|\s[-–]\s|\s(?:or|and|&)\s/i).map((p) => p.trim()).filter(Boolean);
  const countries: string[] = [];
  const regions: string[] = [];
  let city: string | null = null;
  let cityCountry: string | null = null;
  let region: string | null = null;

  parts.forEach((part, i) => {
    const key = clean(part);
    if (!key) return;
    if (REGION_ALIASES[key]) return void regions.push(REGION_ALIASES[key]);
    const isStateCode = /^[A-Z]{2}$/.test(part) && US_STATES.has(part) && i > 0;
    if (isStateCode) {
      // "Berlin, DE" and "Bangalore, IN" use country codes; "Austin, TX" and "Paris, TX" use US states.
      const known = city ? cityToCode.get(fold(city)) : undefined;
      if (known === part) return void countries.push(codeToName.get(part)!);
      region ??= part;
      if (cityCountry) cityCountry = codeToName.get("US")!;
      return void countries.push(codeToName.get("US")!);
    }
    const country = lookup.get(key) ?? (/^[A-Z]{2}$/.test(part) && i > 0 ? codeToName.get(part) : undefined);
    const cityCode = cityToCode.get(key);
    if (cityCode && !city) {
      city = part.replace(/\s*[-–]?\s*\b(remote|hybrid|on-?site)\b\s*[-–]?\s*/gi, "").trim() || part;
      cityCountry = codeToName.get(cityCode)!;
      if (key === "singapore") countries.push(cityCountry);
      return;
    }
    if (country) return void countries.push(country);
    if (US_STATE_NAMES.has(key)) {
      region ??= part;
      return void countries.push(codeToName.get("US")!);
    }
    if (!city && i === 0 && parts.length > 1) city = part;
    else if (!region && i > 0 && city) region = part;
  });

  const named = uniq(countries);
  if (named.length === 0 && cityCountry) named.push(cityCountry);
  // Free text such as "Flexible" followed by nothing recognisable is not a city.
  if (city && named.length === 0) city = region = null;
  return { country: named.length === 1 ? named[0] : null, region, city: named.length > 1 ? null : city, places: uniq([...regions, ...named]) };
}

/** Does any of these places (countries or regions) include the country? */
export function placesInclude(places: string[], country: string): boolean {
  const code = countryCode(country);
  return places.some((p) => p === WORLDWIDE || p === country || (code !== null && REGION_CODES[p]?.includes(code)));
}
