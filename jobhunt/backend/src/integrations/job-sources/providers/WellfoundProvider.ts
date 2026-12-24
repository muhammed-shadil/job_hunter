import { slugify } from "../../../utils/text.js";
import { manualProvider } from "./manual.js";

/** Wellfound pages exist per known role, so free-text titles map to its closest role. */
const role = (query: string) =>
  /flutter/i.test(query) ? "flutter-developer" : /android/i.test(query) ? "android-developer" : /\bios\b/i.test(query) ? "ios-developer"
    : /mobile|cross.?platform/i.test(query) ? "mobile-engineer" : /full.?stack/i.test(query) ? "full-stack-engineer"
    : /front.?end/i.test(query) ? "frontend-engineer" : /back.?end/i.test(query) ? "backend-engineer" : slugify(query);

export const WellfoundProvider = manualProvider({
  id: "wellfound",
  name: "Wellfound",
  homepage: "https://wellfound.com/jobs",
  description: "Opens Wellfound's startup job page for the closest matching role.",
  coverage: "Startups worldwide",
  reason: "Wellfound has no public API and blocks automated access. Its pages cannot be filtered by date through a link.",
  buildLinks({ query, country, city, remote }) {
    const place = city ?? country;
    const path = remote || !place ? `r/${role(query)}` : `l/${role(query)}/${slugify(place)}`;
    return [{ label: "Wellfound", url: `https://wellfound.com/role/${path}` }];
  },
});
