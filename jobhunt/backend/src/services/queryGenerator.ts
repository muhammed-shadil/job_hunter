import { uniq } from "../utils/text.js";

export interface QueryInput {
  targetRole: string;
  skills: string[];
}

const has = (skills: string[], ...names: string[]) => skills.some((s) => names.includes(s.toLowerCase().trim()));

/** Each rule: when the target role mentions this, search for these titles. Hand-written on purpose; no AI. */
const RULES: { when: RegExp; titles: (skills: string[]) => string[] }[] = [
  {
    when: /flutter|dart/i,
    titles: (s) => ["Flutter Developer", "Flutter Engineer", "Flutter Mobile Engineer", ...(has(s, "dart") ? ["Dart Developer"] : []), "Mobile Application Developer", "Android/iOS Developer", "Cross Platform Developer"],
  },
  { when: /react[\s-]?native/i, titles: () => ["React Native Developer", "React Native Engineer", "Mobile Application Developer", "Cross Platform Developer"] },
  {
    when: /mobile|app(lication)? developer/i,
    titles: (s) => [
      "Mobile Application Developer", "Mobile Developer", "Mobile Engineer", "Android/iOS Developer", "Cross Platform Developer",
      ...(has(s, "flutter") ? ["Flutter Developer"] : []), ...(has(s, "react native") ? ["React Native Developer"] : []),
      ...(has(s, "kotlin") ? ["Kotlin Developer"] : []), ...(has(s, "swift") ? ["Swift Developer"] : []),
    ],
  },
  { when: /android/i, titles: (s) => ["Android Developer", "Android Engineer", "Mobile Application Developer", ...(has(s, "kotlin") ? ["Kotlin Developer"] : [])] },
  { when: /\bios\b/i, titles: (s) => ["iOS Developer", "iOS Engineer", "Mobile Application Developer", ...(has(s, "swift") ? ["Swift Developer"] : [])] },
  {
    when: /full[\s-]?stack/i,
    titles: (s) => [
      "Full Stack Developer", "Full Stack Engineer", "Web Developer",
      ...(has(s, "mern", "mongodb") && has(s, "react", "react.js", "mern") ? ["MERN Stack Developer"] : []),
      ...(has(s, "node.js", "node", "nodejs") ? ["Node.js Developer"] : []), ...(has(s, "react", "react.js", "reactjs") ? ["React Developer"] : []),
    ],
  },
  { when: /front[\s-]?end/i, titles: (s) => ["Frontend Developer", "Frontend Engineer", "Web Developer", ...(has(s, "react", "react.js", "reactjs") ? ["React Developer"] : []), ...(has(s, "angular") ? ["Angular Developer"] : []), ...(has(s, "vue", "vue.js") ? ["Vue Developer"] : [])] },
  { when: /back[\s-]?end/i, titles: (s) => ["Backend Developer", "Backend Engineer", ...(has(s, "node.js", "node", "nodejs") ? ["Node.js Developer"] : []), ...(has(s, "java") ? ["Java Developer"] : []), ...(has(s, "python") ? ["Python Developer"] : []), ...(has(s, "go", "golang") ? ["Golang Developer"] : [])] },
  { when: /dev\s?ops|site reliability|\bsre\b/i, titles: () => ["DevOps Engineer", "Site Reliability Engineer", "Platform Engineer", "Cloud Engineer"] },
  { when: /\bqa\b|test(er|ing)?\b|quality/i, titles: () => ["QA Engineer", "Test Engineer", "QA Automation Engineer", "Software Tester"] },
  { when: /data engineer/i, titles: () => ["Data Engineer", "Analytics Engineer", "ETL Developer"] },
  { when: /data analyst/i, titles: () => ["Data Analyst", "Business Intelligence Analyst", "Analytics Analyst"] },
];

const SENIOR = /^(senior|sr\.?|lead|staff|principal)\s+/i;

export function generateQueries({ targetRole, skills }: QueryInput): string[] {
  const role = targetRole.trim().replace(/\s+/g, " ");
  if (!role) return [];
  const level = role.match(SENIOR)?.[1];
  const base = role.replace(SENIOR, "");
  const rule = RULES.find((r) => r.when.test(base));

  const titles = [base, ...(rule ? rule.titles(skills) : [])];
  if (!rule) {
    if (/developer$/i.test(base)) titles.push(base.replace(/developer$/i, "Engineer"));
    else if (/engineer$/i.test(base)) titles.push(base.replace(/engineer$/i, "Developer"));
  }
  // For senior profiles, ask for the senior title and also the plain title: many ads leave the level out.
  const all = level ? [role, ...titles.slice(1, 3).map((t) => `Senior ${t}`), ...titles] : titles;
  const seen = new Set<string>();
  return uniq(all).filter((t) => !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()));
}
