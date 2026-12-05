import type { Rule, StructuredRule } from "./schema.ts";

/** Removes HTML tags and entities and collapses whitespace, for rule and description text. */
export function cleanText(text: string): string {
  return text
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#0?39;|&rsquo;/g, "'")
    .replace(/`/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4 };
const num = (value: string): number => NUMBER_WORDS[value.toLowerCase()] ?? Number(value);

/**
 * Turns rule text into a structured rule when it matches a known rule type.
 * New rule types are added here, with tests, as recurring wording is found.
 */
export function structureRule(text: string): StructuredRule | null {
  const supervision = text.match(
    /under (?:the age of )?(\d+)(?: years)?[^.]*?(?:adult|person) aged (\d+) (?:or|and) over[^.]*?maximum of (\w+) children/i,
  );
  if (supervision) {
    return {
      type: "supervision-ratio",
      underAge: Number(supervision[1]),
      adultMinAge: Number(supervision[2]),
      childrenPerAdult: num(supervision[3]!),
    };
  }

  const range = text.match(/25 ?m(?:etres)? in (\d+)\s*-\s*(\d+) seconds/i);
  if (range) {
    return { type: "lane-speed", minSecondsPer25m: Number(range[1]), maxSecondsPer25m: Number(range[2]) };
  }
  const over = text.match(/over (\d+) seconds to complete 25 ?m/i);
  if (over) {
    return { type: "lane-speed", minSecondsPer25m: Number(over[1]), maxSecondsPer25m: null };
  }
  const under = text.match(/25 ?m(?:etres)? in under (\d+) seconds/i);
  if (under) {
    return { type: "lane-speed", minSecondsPer25m: null, maxSecondsPer25m: Number(under[1]) };
  }
  return null;
}

export function toRule(raw: { label: string | null; text: string }): Rule {
  const text = cleanText(raw.text);
  return {
    label: raw.label,
    text,
    source: "operator",
    structured: structureRule(text),
  };
}
