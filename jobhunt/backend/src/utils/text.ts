const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘",
  rdquo: "”", ldquo: "“", bull: "•", hellip: "…", middot: "·", euro: "€", pound: "£", copy: "©", reg: "®", trade: "™",
  auml: "ä", ouml: "ö", uuml: "ü", Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß", eacute: "é", egrave: "è", agrave: "à",
};

export const decodeEntities = (text: string) =>
  text.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (whole, code: string) => {
    if (code[0] !== "#") return ENTITIES[code] ?? whole;
    const n = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
  });

/** Converts HTML to readable plain text. Descriptions are stored as text, so source HTML can never run in the UI. */
export function htmlToText(html: string | null | undefined): string | null {
  if (!html) return null;
  let text = /&lt;\/?[a-z]/i.test(html) ? decodeEntities(html) : html;
  text = text
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<li[^>]*>/gi, "\n• ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?(p|div|h[1-6]|ul|ol|section|tr|table|article)[^>]*>/gi, "\n")
    .replace(/<\/?[a-z!][^>]*>/gi, "");
  text = decodeEntities(text)
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/•\s*\n+/g, "• ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text || null;
}

export const fold = (text: string) => text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export const slugify = (text: string) =>
  fold(text).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "item";

export const uniq = <T>(items: T[]) => [...new Set(items)];
